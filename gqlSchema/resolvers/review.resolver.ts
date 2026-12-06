import { CreateReviewArgs, EditReviewArgs, InputId, MyContext, NoArgs } from "../../types";
import { requireAdmin, requireAuth, requireCustomer } from "../../utilities/authGuards";
import {
  createReview,
  deleteReview,
  getProductReviews,
  getReviews,
  updateReview,
} from "../../services/review.service";

const reviewResolver = {
  Query: {
    productReviews: async (_parent: unknown, args: InputId) => {
      return getProductReviews(args.id);
    },

    reviews: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);
      return getReviews();
    },
  },
  Mutation: {
    createReview: async (_parent: unknown, args: CreateReviewArgs, context: MyContext) => {
      requireCustomer(context);

      const { rating, productId, userId, review } = args.input;
      return createReview({ rating, productId, userId, review });
    },

    editReview: async (_parent: unknown, args: EditReviewArgs, context: MyContext) => {
      requireCustomer(context);

      const { rating, review, id } = args.input;
      return updateReview(id, rating, review);
    },

    deleteReview: async (_parent: unknown, args: InputId, context: MyContext) => {
      requireAuth(context);
      return deleteReview(args.id as string);
    },
  },
};

export default reviewResolver;
