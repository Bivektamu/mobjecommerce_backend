import { MyContext, NoArgs } from "../../types";
import { requireAdmin } from "../../utilities/authGuards";
import {
  getLowStockProducts,
  getOrderAnalytics,
  getOrdersByCategory,
  getSalesAnalytics,
  getSalesOverTime,
  getUserAnalytics,
} from "../../services/analytics.service";

const analyticsResolver = {
  Query: {
    salesAnalytics: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);
      return getSalesAnalytics();
    },
    orderAnalytics: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);
      return getOrderAnalytics();
    },

    userAnalytics: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);
      return getUserAnalytics();
    },

    salesOverTime: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);
      return getSalesOverTime();
    },

    lowStockProducts: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);
      return getLowStockProducts();
    },

    ordersByCategory: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);
      return getOrdersByCategory();
    },
  },
};

export default analyticsResolver;
