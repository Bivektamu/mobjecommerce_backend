import WishList from "../../dataLayer/schema/WishList";
import { AddToWishListArgs, ErrorCode, MyContext, WishListByUserIdArgs } from "../../types";
import { requireCustomer } from "../../utilities/authGuards";
import gqlError from "../../utilities/graphQLError";

const wishListResolver = {
  Query: {
    wishListByUserId: async (_parent: unknown, args: WishListByUserIdArgs, context: MyContext) => {
      requireCustomer(context);

      const userId = args.userId;

      if (!userId) {
        throw gqlError("User ID not provided", ErrorCode.INPUT_ERROR);
      }

      const wishList = await WishList.findOne({ userId });

      if (!wishList) {
        throw gqlError("Wish list not found", ErrorCode.NOT_FOUND);
      }

      return wishList;
    },
  },
  Mutation: {
    addToWishList: async (_parent: unknown, args: AddToWishListArgs, context: MyContext) => {
      requireCustomer(context);

      const { userId, products } = args.input;

      const updatedWishList = await WishList.findOneAndUpdate(
        { userId },
        {
          userId,
          products,
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
        },
      );
      return updatedWishList;
    },
  },
};

export default wishListResolver;
