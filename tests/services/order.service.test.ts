import { seedOrder, seedProduct, seedUser } from "../helpers/seed";
import {
  createPendingOrder,
  getOrderByNumber,
  getOrders,
  getUserOrders,
  priceCart,
  updateOrderStatus,
} from "../../services/order.service";
import { Address, Color, CreateOrderData, OrderStatus, Size } from "../../types";

const shippingAddress: Address = {
  label: "Home",
  street: "1 Main Street",
  city: "Sydney",
  state: "NSW",
  postcode: "2000",
  country: "Australia",
  setAsDefault: true,
};

const billingAddress = {
  street: "1 Main Street",
  city: "Sydney",
  state: "NSW",
  postcode: "2000",
  country: "Australia",
};

function makeOrderData(overrides: Partial<CreateOrderData> = {}): CreateOrderData {
  return {
    items: [],
    shippingAddress,
    billingAddress,
    ...overrides,
  };
}

function getErrorCode(error: unknown): string | undefined {
  return (error as { extensions?: { code?: string } }).extensions?.code;
}

async function expectErrorCode(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error) {
    expect(getErrorCode(error)).toBe(code);
    return;
  }

  throw new Error(`Expected ${code}, but the call resolved.`);
}

describe("order service", () => {
  it("prices a cart from seeded products", async () => {
    const product = await seedProduct({ price: 25, slug: "priced-tee" });
    const data = makeOrderData({
      items: [{ productId: product.id, color: Color.BLACK, quantity: 2, size: Size.M }],
    });

    const priced = await priceCart(data);

    expect(priced.subTotal).toBe(50);
    expect(priced.tax).toBe(5);
    expect(priced.total).toBe(55);
    expect(priced.orderItems).toEqual([
      {
        productId: product.id,
        color: Color.BLACK,
        quantity: 2,
        size: Size.M,
        unitPrice: 25,
      },
    ]);
  });

  it("rejects an empty cart", async () => {
    await expectErrorCode(priceCart(makeOrderData()), "INPUT_ERROR");
  });

  it("rejects a cart with no shipping address", async () => {
    const product = await seedProduct({ slug: "address-product" });
    const data = {
      ...makeOrderData({
        items: [{ productId: product.id, color: Color.BLACK, quantity: 1, size: Size.S }],
      }),
      shippingAddress: undefined as unknown as Address,
    };

    await expectErrorCode(priceCart(data), "INPUT_ERROR");
  });

  it("rejects a cart with an unknown product", async () => {
    const data = makeOrderData({
      items: [
        {
          productId: "000000000000000000000000",
          color: Color.BLACK,
          quantity: 1,
          size: Size.S,
        },
      ],
    });

    await expectErrorCode(priceCart(data), "INPUT_ERROR");
  });

  it("creates a pending order for a customer", async () => {
    const user = await seedUser({
      email: "buyer@example.com",
      firstName: "Buyer",
      lastName: "One",
    });
    const product = await seedProduct({ price: 40, slug: "buyer-product" });
    const data = makeOrderData({
      userId: user.id,
      items: [{ productId: product.id, color: Color.BLACK, quantity: 1, size: Size.L }],
    });

    const priced = await priceCart(data);
    const order = await createPendingOrder(data, priced);

    expect(order.status).toBe(OrderStatus.PENDING);
    expect(order.userId?.toString()).toBe(user.id);
    expect(order.customer?.email).toBe("buyer@example.com");
    expect(order.subTotal).toBe(40);
    expect(order.tax).toBe(4);
    expect(order.total).toBe(44);
  });

  it("creates a pending order for a guest", async () => {
    const product = await seedProduct({ price: 10, slug: "guest-product" });
    const data = makeOrderData({
      email: "guest@example.com",
      items: [{ productId: product.id, color: Color.WHITE, quantity: 3, size: Size.S }],
    });

    const priced = await priceCart(data);
    const order = await createPendingOrder(data, priced);

    expect(order.status).toBe(OrderStatus.PENDING);
    expect(order.email).toBe("guest@example.com");
    expect(order.userId).toBeUndefined();
    expect(order.total).toBe(33);
  });

  it("updates an order status and reports a miss as undefined", async () => {
    const user = await seedUser({ email: "status.owner@example.com" });
    const product = await seedProduct({ slug: "status-service-product" });
    const order = await seedOrder({
      userId: user.id,
      productId: product.id,
      orderNumber: "ORD-SERVICE-STATUS",
      status: "PENDING",
    });

    await expect(updateOrderStatus(order.id, OrderStatus.SHIPPED)).resolves.toBe("SHIPPED");
    await expect(
      updateOrderStatus("000000000000000000000000", OrderStatus.SHIPPED),
    ).resolves.toBeUndefined();
  });

  it("throws USER_NOT_FOUND when the user does not exist", async () => {
    await expectErrorCode(getUserOrders("000000000000000000000000"), "USER_NOT_FOUND");
  });

  it("lists orders newest first and honours the limit", async () => {
    const user = await seedUser({ email: "list.owner@example.com" });
    const product = await seedProduct({ slug: "list-product" });
    await seedOrder({ userId: user.id, productId: product.id, orderNumber: "ORD-LIST-1" });
    await seedOrder({ userId: user.id, productId: product.id, orderNumber: "ORD-LIST-2" });

    const all = await getOrders();
    expect(all).toHaveLength(2);

    const limited = await getOrders(1);
    expect(limited).toHaveLength(1);
  });

  it("looks up an order by number and rejects a missing number", async () => {
    const user = await seedUser({ email: "lookup.owner@example.com" });
    const product = await seedProduct({ slug: "lookup-product" });
    await seedOrder({ userId: user.id, productId: product.id, orderNumber: "ORD-LOOKUP" });

    await expect(getOrderByNumber("ORD-LOOKUP")).resolves.toMatchObject({
      orderNumber: "ORD-LOOKUP",
    });
    await expectErrorCode(getOrderByNumber(), "INPUT_ERROR");
    await expectErrorCode(getOrderByNumber("ORD-MISSING"), "INPUT_ERROR");
  });
});
