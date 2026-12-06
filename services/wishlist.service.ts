import WishList from "../dataLayer/schema/WishList";
import { ErrorCode, WishListProductData } from "../types";
import gqlError from "../utilities/graphQLError";

type WishListDocument = InstanceType<typeof WishList>;

export async function getWishListByUserId(userId?: string): Promise<WishListDocument> {
  if (!userId) {
    throw gqlError("User ID not provided", ErrorCode.INPUT_ERROR);
  }

  const wishList = await WishList.findOne({ userId });

  if (!wishList) {
    throw gqlError("Wish list not found", ErrorCode.NOT_FOUND);
  }

  return wishList;
}

export async function upsertWishList(
  userId: string,
  products?: WishListProductData[],
): Promise<WishListDocument | null> {
  return WishList.findOneAndUpdate(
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
}
