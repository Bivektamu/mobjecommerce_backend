import { AddToWishListArgs, MyContext, WishListByUserIdArgs } from "../../types";
import { requireCustomer, resolveCustomerId } from "../../utilities/authGuards";
import { getWishListByUserId, upsertWishList } from "../../services/wishlist.service";

const wishListResolver = {
  Query: {
    wishListByUserId: async (_parent: unknown, args: WishListByUserIdArgs, context: MyContext) => {
      const targetId = resolveCustomerId(context, args.userId);
      return getWishListByUserId(targetId);
    },
  },
  Mutation: {
    addToWishList: async (_parent: unknown, args: AddToWishListArgs, context: MyContext) => {
      const customer = requireCustomer(context);

      const { products } = args.input;
      return upsertWishList(customer.id, products);
    },
  },
};

export default wishListResolver;
