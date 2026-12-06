import {
  MyContext,
  OrderByNumberArgs,
  OrdersArgs,
  UpdateOrderStatusArgs,
  UserOrdersArgs,
} from "../../types";
import { requireAdmin, requireAuth } from "../../utilities/authGuards";
import {
  getOrderByNumber,
  getOrders,
  getUserOrders,
  updateOrderStatus,
} from "../../services/order.service";

const orderResolver = {
  Query: {
    orders: async (_parent: unknown, args: OrdersArgs, context: MyContext) => {
      requireAdmin(context);
      return getOrders(args.limit);
    },

    userOrders: async (_parent: unknown, args: UserOrdersArgs, context: MyContext) => {
      requireAuth(context);
      return getUserOrders(args.id as string);
    },

    orderByNumber: async (_parent: unknown, args: OrderByNumberArgs, context: MyContext) => {
      requireAuth(context);
      return getOrderByNumber(args.orderNumber);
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
      return updateOrderStatus(id, status);
    },
  },
};

export default orderResolver;
