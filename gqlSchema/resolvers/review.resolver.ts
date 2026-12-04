import Review from "../../dataLayer/schema/Review";
import {
  CreateReviewArgs,
  EditReviewArgs,
  ErrorCode,
  InputId,
  MyContext,
  NoArgs,
  ValidateSchema,
} from "../../types";
import { validateOrThrow } from "../../utilities/validateForm";
import { requireAdmin, requireAuth, requireCustomer } from "../../utilities/authGuards";
import gqlError from "../../utilities/graphQLError";

const reviewResolver = {
  Query: {
    productReviews: async (_parent: unknown, args: InputId) => {
      const productId = args.id;
      if (!productId) {
        throw gqlError("Product ID not provided", ErrorCode.INPUT_ERROR);
      }
      const reviews = await Review.find({ productId }).populate(
        "userId",
        "email firstName lastName",
      );
      return reviews;
    },

    reviews: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);

      const reviews = await Review.find()
        .populate("userId", "firstName lastName email")
        .populate("productId", "title imgs");
      return reviews;
    },
  },

  Mutation: {
    createReview: async (_parent: unknown, args: CreateReviewArgs, context: MyContext) => {
      requireCustomer(context);

      const { rating, productId, userId, review } = args.input;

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

      return await newReview.save();
    },

    editReview: async (_parent: unknown, args: EditReviewArgs, context: MyContext) => {
      requireCustomer(context);

      const { rating, review, id } = args.input;

      const validateSchema: ValidateSchema[] = [
        { value: rating, name: "rating", type: "number" },
        { value: review, name: "review", type: "string" },
      ];

      validateOrThrow(validateSchema, "Edit Review fields error");

      const editedReview = await Review.findByIdAndUpdate(id, {
        rating,
        review,
      });

      return editedReview;
    },

    deleteReview: async (_parent: unknown, args: InputId, context: MyContext) => {
      requireAuth(context);

      const { id } = args;
      const deletedReview = await Review.findByIdAndDelete(id);
      if (deletedReview) {
        return {
          success: true,
        };
      }
      throw gqlError("Review not found", ErrorCode.NOT_FOUND);
    },
  },
};

export default reviewResolver;
