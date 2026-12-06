import Order from "../dataLayer/schema/Order";
import Product from "../dataLayer/schema/Product";
import User from "../dataLayer/schema/User";
import { CreateOrderData, ErrorCode, OrderItem, OrderStatus, PricedCart } from "../types";
import gqlError from "../utilities/graphQLError";
import getOrderNumber from "../utilities/getOrderNumber";

type OrderDocument = InstanceType<typeof Order>;

export async function getOrders(limit?: number): Promise<OrderDocument[]> {
  const ordersQuery = Order.find().sort({ createdAt: -1 });
  if (limit !== undefined) ordersQuery.limit(limit);
  return ordersQuery;
}

export async function getUserOrders(userId: string): Promise<OrderDocument[]> {
  const user = await User.findById(userId);
  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }

  return Order.find({ userId }).sort({ createdAt: -1 });
}

export async function getOrderByNumber(orderNumber?: string): Promise<OrderDocument> {
  if (!orderNumber) {
    throw gqlError("Order number not provided", ErrorCode.INPUT_ERROR);
  }

  const order = await Order.find({ orderNumber });
  if (order.length < 1) {
    throw gqlError("Order not found", ErrorCode.INPUT_ERROR);
  }

  return order[0];
}

export async function updateOrderStatus(
  id: string,
  status: OrderStatus,
): Promise<OrderStatus | undefined> {
  const updateState = await Order.updateOne(
    { _id: id },
    {
      $set: {
        status,
      },
    },
  );

  const { acknowledged, modifiedCount } = updateState;
  if (acknowledged && modifiedCount === 1) {
    return status;
  }

  return undefined;
}

export async function priceCart(data: CreateOrderData): Promise<PricedCart> {
  if (!data.items.length) {
    throw gqlError("Cart is Empty", ErrorCode.INPUT_ERROR);
  }
  if (!data.shippingAddress) {
    throw gqlError("Shipping Address is missing", ErrorCode.INPUT_ERROR);
  }

  const products = await Product.find({
    _id: {
      $in: data.items.map((item) => item.productId),
    },
  });

  let subTotal = 0;

  const orderItems: OrderItem[] = data.items.map((item) => {
    const product = products.find((candidate) => candidate.id === item.productId);

    if (!product) {
      throw gqlError("Invalid Product in cart", ErrorCode.INPUT_ERROR);
    }

    subTotal += item.quantity * product.price;
    return {
      productId: product._id.toString(),
      color: item.color,
      quantity: item.quantity,
      size: item.size,
      unitPrice: product.price,
    };
  });

  const tax = Math.round(subTotal * 0.1);
  const total = subTotal + tax;

  return { subTotal, tax, total, orderItems };
}

export async function createPendingOrder(
  data: CreateOrderData,
  priced: PricedCart,
): Promise<OrderDocument> {
  const orderNumber = await getOrderNumber();

  if (data.userId) {
    const user = await User.findById(data.userId);
    if (!user) {
      throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
    }

    return Order.create({
      userId: data.userId,
      customer: {
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
      },
      orderNumber,
      subTotal: priced.subTotal,
      status: OrderStatus.PENDING,
      tax: priced.tax,
      total: priced.total,
      shippingAddress: data.shippingAddress,
      items: priced.orderItems,
    });
  }

  return Order.create({
    orderNumber,
    subTotal: priced.subTotal,
    status: OrderStatus.PENDING,
    tax: priced.tax,
    total: priced.total,
    shippingAddress: data.shippingAddress,
    email: data.email,
    items: priced.orderItems,
  });
}
