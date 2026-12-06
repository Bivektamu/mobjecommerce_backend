import {
  CreateOrder,
  CreateOrderData,
  ErrorCode,
  MyContext,
  OrderByPaymentIntentArgs,
} from "../../types";
import gqlError from "../../utilities/graphQLError";
import { createPaymentIntent, getOrderByPaymentIntent } from "../../services/payment.service";

const paymentResolvers = {
  Mutation: {
    createPaymentIntent: async (_parent: unknown, args: CreateOrder, context: MyContext) => {
      const { items, shippingAddress, email, billingAddress } = args.input;
      const { auth } = context;

      if (!email && !auth) {
        throw gqlError("User Id or email not provided", ErrorCode.INPUT_ERROR);
      }

      const data: CreateOrderData = {
        items,
        shippingAddress,
        billingAddress,
        ...(email ? { email } : {}),
        ...(auth ? { userId: auth.id } : {}),
      };

      return createPaymentIntent(data);
    },
  },
  Query: {
    orderByPaymentIntent: async (_parent: unknown, args: OrderByPaymentIntentArgs) => {
      return getOrderByPaymentIntent(args.paymentIntentId);
    },
  },
};

export default paymentResolvers;
