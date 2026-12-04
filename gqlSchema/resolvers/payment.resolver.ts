import {
  CreateOrder,
  ErrorCode,
  MyContext,
  OrderByPaymentIntentArgs,
  OrderItem,
  OrderStatus,
} from "../../types";
import Product from "../../dataLayer/schema/Product";
import Order from "../../dataLayer/schema/Order";
import getOrderNumber from "../../utilities/getOrderNumber";
import { stripe } from "../../lib/stripe";
import User from "../../dataLayer/schema/User";
import getCountryCode from "../../utilities/getCountryCode";
import Stripe from "stripe";
import gqlError from "../../utilities/graphQLError";

type OrderDocument = InstanceType<typeof Order>;

const paymentResolvers = {
  Mutation: {
    createPaymentIntent: async (_parent: unknown, args: CreateOrder, context: MyContext) => {
      const { items, shippingAddress, email, billingAddress } = args.input;
      const { auth } = context;

      if (!email && !auth) {
        throw gqlError("User Id or email not provided", ErrorCode.INPUT_ERROR);
      }

      if (!items.length) {
        throw gqlError("Cart is Empty", ErrorCode.INPUT_ERROR);
      }
      if (!shippingAddress) {
        throw gqlError("Shipping Address is missing", ErrorCode.INPUT_ERROR);
      }

      const products = await Product.find({
        _id: {
          $in: items.map((i) => i.productId),
        },
      });

      let subTotal = 0;

      const orderItems: OrderItem[] = items.map((item) => {
        const product = products.find((p) => p.id === item.productId);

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

      const { street, city, state, postcode, building, country } = shippingAddress;

      const plainAddress = building
        ? building + ","
        : "" + `${street}, ${city}, ${state}, ${postcode}, ${country}`;
      const plainBilling = billingAddress.building
        ? billingAddress.building + ","
        : "" +
          `${billingAddress.street}, ${billingAddress.city}, ${billingAddress.state}, ${billingAddress.postcode}, ${billingAddress.country}`;

      const orderNumber = await getOrderNumber();

      let newPaymentIntent: Stripe.PaymentIntentCreateParams;
      let order: OrderDocument;

      if (auth) {
        const user = await User.findById(auth.id);

        if (!user) {
          throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
        }

        const customer = {
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
        };

        order = await Order.create({
          userId: auth?.id,
          customer: customer,
          orderNumber: orderNumber,
          subTotal,
          status: OrderStatus.PENDING,
          tax,
          total,
          shippingAddress,
          items: orderItems,
        });

        newPaymentIntent = {
          receipt_email: user.email,
          amount: total * 100,
          currency: "aud",
          shipping: {
            name: user.firstName + " " + user.lastName,
            address: {
              line1: street as string,
              city: city as string,
              state: state as string,
              postal_code: postcode as string,
              country: getCountryCode(country as string),
            },
          },
          metadata: {
            isGuest: "false",
            email: user.email,
            orderId: order.id,
            customer: `${customer.firstName} ${customer.lastName}`,
            shippingAddress: plainAddress,
            billingAddress: plainBilling,
          },
          automatic_payment_methods: {
            enabled: true,
          },
        };
      } else {
        order = await Order.create({
          orderNumber: orderNumber,
          subTotal,
          status: OrderStatus.PENDING,
          tax,
          total,
          shippingAddress,
          email: email,
          items: orderItems,
        });

        newPaymentIntent = {
          receipt_email: email!,
          amount: total * 100,
          currency: "aud",
          shipping: {
            name: "guest",
            address: {
              line1: street as string,
              city: city as string,
              state: state as string,
              postal_code: postcode as string,
              country: getCountryCode(country as string),
            },
          },
          metadata: {
            isGuest: "true",
            email: email!,
            orderId: order.id,
            customer: `guest`,
            shippingAddress: plainAddress,
            billingAddress: plainBilling,
          },
          automatic_payment_methods: {
            enabled: true,
          },
        };
      }
      const paymentIntent = await stripe.paymentIntents.create(newPaymentIntent);
      order.stripePaymentIntentId = paymentIntent.id;
      await order.save();
      return {
        clientSecret: paymentIntent.client_secret,
        orderId: order.id,
      };
    },
  },
  Query: {
    orderByPaymentIntent: async (_parent: unknown, args: OrderByPaymentIntentArgs) => {
      const order = await Order.findOne({ stripePaymentIntentId: args.paymentIntentId });
      if (!order) {
        throw gqlError("Order not found", ErrorCode.NOT_FOUND);
      }
      return order;
    },
  },
};

export default paymentResolvers;
