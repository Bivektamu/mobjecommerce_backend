import Review from "../dataLayer/schema/Review";
import { CreateReviewData, ErrorCode, ValidateSchema } from "../types";
import gqlError from "../utilities/graphQLError";
import { validateOrThrow } from "../utilities/validateForm";

type ReviewDocument = InstanceType<typeof Review>;

export async function getProductReviews(productId?: string): Promise<ReviewDocument[]> {
  if (!productId) {
    throw gqlError("Product ID not provided", ErrorCode.INPUT_ERROR);
  }

  const reviews = await Review.find({ productId }).populate("userId", "email firstName lastName");
  return reviews;
}

export async function getReviews(): Promise<ReviewDocument[]> {
  const reviews = await Review.find()
    .populate("userId", "firstName lastName email")
    .populate("productId", "title imgs");
  return reviews;
}

export async function createReview(data: CreateReviewData): Promise<ReviewDocument> {
  const { rating, productId, userId, review } = data;

  const validateSchema: ValidateSchema[] = [
    { value: rating, name: "rating", type: "number" },
    { value: productId, name: "productId", type: "string" },
    { value: userId, name: "userId", type: "string" },
    { value: review, name: "review", type: "string" },
  ];

  validateOrThrow(validateSchema, "Login fields error");

  const newReview = new Review({
    rating,
    productId,
    userId,
    review,
  });

  return newReview.save();
}

export async function updateReview(
  id: string,
  rating: number,
  review: string,
): Promise<ReviewDocument | null> {
  const validateSchema: ValidateSchema[] = [
    { value: rating, name: "rating", type: "number" },
    { value: review, name: "review", type: "string" },
  ];

  validateOrThrow(validateSchema, "Edit Review fields error");

  return Review.findByIdAndUpdate(id, {
    rating,
    review,
  });
}

export async function deleteReview(id: string): Promise<{ success: true }> {
  const deletedReview = await Review.findByIdAndDelete(id);
  if (deletedReview) {
    return {
      success: true,
    };
  }

  throw gqlError("Review not found", ErrorCode.NOT_FOUND);
}
