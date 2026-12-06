import { seedProduct, seedUser, seedWishList } from "../helpers/seed";
import { getWishListByUserId, upsertWishList } from "../../services/wishlist.service";
import { ErrorCode, WishListProductData } from "../../types";

function getErrorCode(error: unknown): string | undefined {
  return (error as { extensions?: { code?: string } }).extensions?.code;
}

async function expectErrorCode(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error) {
    expect(getErrorCode(error)).toBe(code);
    return;
  }

  throw new Error(`Expected ${code}, but the call resolved.`);
}

describe("wishlist service", () => {
  it("returns the wishlist saved for the user", async () => {
    const user = await seedUser({ email: "wishlist.owner@example.com" });
    const product = await seedProduct({ slug: "wished-product" });
    await seedWishList({ userId: user.id, productId: product.id });

    const wishList = await getWishListByUserId(user.id);

    expect(wishList).not.toBeNull();
    expect(wishList.products).toHaveLength(1);
    expect(wishList.products[0].id.toString()).toBe(product.id);
  });

  it("throws INPUT_ERROR when the user id is missing", async () => {
    await expectErrorCode(getWishListByUserId(), ErrorCode.INPUT_ERROR);
  });

  it("throws NOT_FOUND when the user has no wishlist", async () => {
    const user = await seedUser({ email: "wishlist.missing@example.com" });

    await expectErrorCode(getWishListByUserId(user.id), ErrorCode.NOT_FOUND);
  });

  it("creates the wishlist on the first upsert", async () => {
    const user = await seedUser({ email: "wishlist.first@example.com" });
    const product = await seedProduct({ slug: "first-wish-product" });
    const products: WishListProductData[] = [{ id: product.id }];

    const created = await upsertWishList(user.id, products);

    expect(created).not.toBeNull();
    expect(created?.userId?.toString()).toBe(user.id);
    expect(created?.products).toHaveLength(1);
    expect(created?.products?.[0].id.toString()).toBe(product.id);

    const fetched = await getWishListByUserId(user.id);
    expect(fetched.products).toHaveLength(1);
  });

  it("replaces the products on a later upsert and keeps the same document", async () => {
    const user = await seedUser({ email: "wishlist.replace@example.com" });
    const firstProduct = await seedProduct({ slug: "replace-wish-one" });
    const secondProduct = await seedProduct({ slug: "replace-wish-two" });
    const original = await seedWishList({ userId: user.id, productId: firstProduct.id });

    const replaced = await upsertWishList(user.id, [{ id: secondProduct.id }]);

    expect(replaced?._id.toString()).toBe(original._id.toString());
    expect(replaced?.products).toHaveLength(1);
    expect(replaced?.products?.[0].id.toString()).toBe(secondProduct.id);
  });

  it("empties the wishlist when upserted with no products", async () => {
    const user = await seedUser({ email: "wishlist.empty@example.com" });
    const product = await seedProduct({ slug: "empty-wish-product" });
    await seedWishList({ userId: user.id, productId: product.id });

    const emptied = await upsertWishList(user.id, []);

    expect(emptied?.products).toHaveLength(0);

    const fetched = await getWishListByUserId(user.id);
    expect(fetched.products).toHaveLength(0);
  });
});
