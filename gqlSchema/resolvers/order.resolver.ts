import {
  MyContext,
  OrderByNumberArgs,
  OrdersArgs,
  UpdateOrderStatusArgs,
  UserOrdersArgs,
} from "../../types";
import {
  requireAdmin,
  requireAuth,
  requireOwnerOrReadAll,
  resolveReadUserId,
} from "../../utilities/authGuards";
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
      const targetId = resolveReadUserId(context, args.id);
      return getUserOrders(targetId);
    },

    orderByNumber: async (_parent: unknown, args: OrderByNumberArgs, context: MyContext) => {
      requireAuth(context);
      const order = await getOrderByNumber(args.orderNumber);
      requireOwnerOrReadAll(context, order.userId?.toString());
      return order;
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
