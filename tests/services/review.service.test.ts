import Review from "../../dataLayer/schema/Review";
import { seedProduct, seedReview, seedUser } from "../helpers/seed";
import {
  createReview,
  deleteReview,
  getProductReviews,
  getReviews,
  updateReview,
} from "../../services/review.service";
import { CreateReviewData, ErrorCode } from "../../types";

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

function makeReviewData(
  userId: string,
  productId: string,
  overrides: Partial<CreateReviewData> = {},
): CreateReviewData {
  return {
    userId,
    productId,
    rating: 4,
    review: "Solid quality.",
    ...overrides,
  };
}

describe("review service", () => {
  it("returns only the requested product's reviews with the author populated", async () => {
    const author = await seedUser({ email: "review.author@example.com" });
    const otherAuthor = await seedUser({ email: "review.other@example.com" });
    const product = await seedProduct({ slug: "reviewed-product" });
    const otherProduct = await seedProduct({ slug: "unreviewed-product" });
    await seedReview({ userId: author.id, productId: product.id, review: "Fits well." });
    await seedReview({
      userId: otherAuthor.id,
      productId: product.id,
      rating: 2,
      review: "Runs small.",
    });
    await seedReview({ userId: author.id, productId: otherProduct.id });

    const reviews = await getProductReviews(product.id);

    expect(reviews).toHaveLength(2);
    const authors = reviews.map((review) => (review.userId as unknown as { id: string }).id);
    expect(authors).toContain(author.id);
    expect(authors).toContain(otherAuthor.id);
  });

  it("does not leak the author's password through the populated user", async () => {
    const author = await seedUser({ email: "review.leak@example.com", password: "SeedPass123!" });
    const product = await seedProduct({ slug: "leak-check-product" });
    await seedReview({ userId: author.id, productId: product.id });

    const reviews = await getProductReviews(product.id);

    const populatedUser = reviews[0].userId as unknown as {
      password?: unknown;
      email?: string;
      firstName?: string;
      lastName?: string;
    };
    expect(populatedUser).toMatchObject({
      email: "review.leak@example.com",
      firstName: "Seed",
      lastName: "User",
    });
    expect(populatedUser.password).toBeUndefined();
  });

  it("returns an empty list for a product with no reviews", async () => {
    const product = await seedProduct({ slug: "silent-product" });

    await expect(getProductReviews(product.id)).resolves.toEqual([]);
  });

  it("throws INPUT_ERROR when the product id is missing", async () => {
    await expectErrorCode(getProductReviews(), ErrorCode.INPUT_ERROR);
    await expectErrorCode(getProductReviews(""), ErrorCode.INPUT_ERROR);
  });

  it("returns every review with the user and product populated", async () => {
    const author = await seedUser({ email: "review.all@example.com" });
    const product = await seedProduct({ slug: "all-reviews-product", title: "All Reviews Tee" });
    await seedReview({ userId: author.id, productId: product.id });

    const reviews = await getReviews();

    expect(reviews).toHaveLength(1);
    expect(reviews[0].userId).toMatchObject({ email: "review.all@example.com" });
    expect(reviews[0].productId).toMatchObject({ title: "All Reviews Tee" });
  });

  it("creates a review and persists the rating and text", async () => {
    const author = await seedUser({ email: "review.create@example.com" });
    const product = await seedProduct({ slug: "create-review-product" });

    const created = await createReview(
      makeReviewData(author.id, product.id, { rating: 3, review: "Runs small." }),
    );

    expect(created.rating).toBe(3);
    expect(created.review).toBe("Runs small.");
    expect(await Review.countDocuments()).toBe(1);
  });

  it("rejects a zero rating with the create validation error and field errors", async () => {
    const author = await seedUser({ email: "review.zero@example.com" });
    const product = await seedProduct({ slug: "zero-rating-product" });

    let caught: unknown;
    try {
      await createReview(makeReviewData(author.id, product.id, { rating: 0 }));
    } catch (error) {
      caught = error;
    }

    const gqlError = caught as {
      message?: string;
      extensions?: { code?: string; extra?: Record<string, string> };
    };
    expect(gqlError.message).toBe("Login fields error");
    expect(gqlError.extensions?.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(gqlError.extensions?.extra).toEqual({ rating: "Please insert valid rating." });
  });

  it("rejects an empty review text with a validation error", async () => {
    const author = await seedUser({ email: "review.empty@example.com" });
    const product = await seedProduct({ slug: "empty-review-product" });

    await expectErrorCode(
      createReview(makeReviewData(author.id, product.id, { review: "" })),
      ErrorCode.VALIDATION_ERROR,
    );
  });

  it("updates a review and returns the document as it was before the update", async () => {
    const author = await seedUser({ email: "review.update@example.com" });
    const product = await seedProduct({ slug: "update-review-product" });
    const review = await seedReview({
      userId: author.id,
      productId: product.id,
      rating: 5,
      review: "Great product.",
    });

    const returned = await updateReview(review.id, 2, "Not for me.", author.id);

    expect(returned?.rating).toBe(5);
    expect(returned?.review).toBe("Great product.");

    const persisted = await Review.findById(review.id);
    expect(persisted?.rating).toBe(2);
    expect(persisted?.review).toBe("Not for me.");
  });

  it("throws NOT_FOUND when updating a review that does not exist", async () => {
    await expectErrorCode(
      updateReview("000000000000000000000000", 2, "Not for me.", "owner-id"),
      ErrorCode.NOT_FOUND,
    );
  });

  it("rejects updating another user's review with FORBIDDEN and leaves it unchanged", async () => {
    const author = await seedUser({ email: "review.owner.edit@example.com" });
    const other = await seedUser({ email: "review.other.edit@example.com" });
    const product = await seedProduct({ slug: "owned-edit-product" });
    const review = await seedReview({
      userId: author.id,
      productId: product.id,
      rating: 5,
      review: "Owner's text.",
    });

    await expectErrorCode(updateReview(review.id, 1, "Hijacked.", other.id), ErrorCode.FORBIDDEN);

    const persisted = await Review.findById(review.id);
    expect(persisted?.rating).toBe(5);
    expect(persisted?.review).toBe("Owner's text.");
  });

  it("rejects an invalid edit with the edit validation message", async () => {
    const author = await seedUser({ email: "review.edit@example.com" });
    const product = await seedProduct({ slug: "edit-validation-product" });
    const review = await seedReview({ userId: author.id, productId: product.id });

    let caught: unknown;
    try {
      await updateReview(review.id, 0, "Edited text.", author.id);
    } catch (error) {
      caught = error;
    }

    const gqlError = caught as {
      message?: string;
      extensions?: { code?: string; extra?: Record<string, string> };
    };
    expect(gqlError.message).toBe("Edit Review fields error");
    expect(gqlError.extensions?.code).toBe(ErrorCode.VALIDATION_ERROR);
  });

  it("deletes a review owned by the requester and reports success", async () => {
    const author = await seedUser({ email: "review.delete@example.com" });
    const product = await seedProduct({ slug: "delete-review-product" });
    const review = await seedReview({ userId: author.id, productId: product.id });

    await expect(deleteReview(review.id, author.id, false)).resolves.toEqual({ success: true });
    expect(await Review.countDocuments()).toBe(0);
  });

  it("lets a full admin delete any review", async () => {
    const author = await seedUser({ email: "review.admin.delete@example.com" });
    const product = await seedProduct({ slug: "admin-delete-review-product" });
    const review = await seedReview({ userId: author.id, productId: product.id });

    await expect(deleteReview(review.id, "admin-id", true)).resolves.toEqual({ success: true });
    expect(await Review.countDocuments()).toBe(0);
  });

  it("rejects deleting another user's review with FORBIDDEN and leaves it", async () => {
    const author = await seedUser({ email: "review.owner.delete@example.com" });
    const other = await seedUser({ email: "review.other.delete@example.com" });
    const product = await seedProduct({ slug: "owned-delete-product" });
    const review = await seedReview({ userId: author.id, productId: product.id });

    await expectErrorCode(deleteReview(review.id, other.id, false), ErrorCode.FORBIDDEN);
    expect(await Review.countDocuments()).toBe(1);
  });

  it("throws NOT_FOUND when deleting a review that does not exist", async () => {
    await expectErrorCode(
      deleteReview("000000000000000000000000", "requester-id", false),
      ErrorCode.NOT_FOUND,
    );
  });
});
