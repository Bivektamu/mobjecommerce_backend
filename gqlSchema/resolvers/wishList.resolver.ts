import { AddToWishListArgs, MyContext, WishListByUserIdArgs } from "../../types";
import { requireCustomer } from "../../utilities/authGuards";
import { getWishListByUserId, upsertWishList } from "../../services/wishlist.service";

const wishListResolver = {
  Query: {
    wishListByUserId: async (_parent: unknown, args: WishListByUserIdArgs, context: MyContext) => {
      requireCustomer(context);
      return getWishListByUserId(args.userId);
    },
  },
  Mutation: {
    addToWishList: async (_parent: unknown, args: AddToWishListArgs, context: MyContext) => {
      requireCustomer(context);

      const { userId, products } = args.input;
      return upsertWishList(userId, products);
    },
  },
};

export default wishListResolver;
