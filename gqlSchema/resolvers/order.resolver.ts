import UserSchem from "../../dataLayer/schema/User";
import Order from "../../dataLayer/schema/Order";
import {
  ErrorCode,
  MyContext,
  OrderByNumberArgs,
  OrdersArgs,
  UpdateOrderStatusArgs,
  UserOrdersArgs,
} from "../../types";
import { requireAdmin, requireAuth } from "../../utilities/authGuards";
import gqlError from "../../utilities/graphQLError";

const orderResolver = {
  Query: {
    orders: async (_parent: unknown, args: OrdersArgs, context: MyContext) => {
      requireAdmin(context);

      const limit = args.limit;
      const ordersQuery = Order.find().sort({
        createdAt: -1,
      });
      if (limit !== undefined) ordersQuery.limit(limit);
      const orders = await ordersQuery;
      return orders;
    },

    userOrders: async (_parent: unknown, args: UserOrdersArgs, context: MyContext) => {
      requireAuth(context);

      const id = args.id;
      const findUser = await UserSchem.findById(id);
      if (!findUser) {
        throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
      }

      const orders = await Order.find({ userId: id }).sort({ createdAt: -1 });
      return orders;
    },

    orderByNumber: async (_parent: unknown, args: OrderByNumberArgs, context: MyContext) => {
      requireAuth(context);

      const orderNumber = args.orderNumber;
      if (!orderNumber) {
        throw gqlError("Order number not provided", ErrorCode.INPUT_ERROR);
      }

      const order = await Order.find({ orderNumber });
      if (order.length < 1) {
        throw gqlError("Order not found", ErrorCode.INPUT_ERROR);
      }
      return order[0];
    },
  },
  Mutation: {
    updateOrderStatus: async (
      _parent: unknown,
      args: UpdateOrderStatusArgs,
      context: MyContext,
    ) => {
      requireAdmin(context);

      const { id, status } = args.input;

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
    },
  },
};

export default orderResolver;
