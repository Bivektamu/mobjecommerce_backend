import { CreateReviewArgs, EditReviewArgs, InputId, MyContext, NoArgs } from "../../types";
import {
  isFullAdmin,
  requireAdmin,
  requireAuth,
  requireCustomer,
} from "../../utilities/authGuards";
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
      const customer = requireCustomer(context);

      const { rating, productId, review } = args.input;
      return createReview({ rating, productId, userId: customer.id, review });
    },

    editReview: async (_parent: unknown, args: EditReviewArgs, context: MyContext) => {
      const customer = requireCustomer(context);

      const { rating, review, id } = args.input;
      return updateReview(id, rating, review, customer.id);
    },

    deleteReview: async (_parent: unknown, args: InputId, context: MyContext) => {
      const auth = requireAuth(context);
      return deleteReview(args.id as string, auth.id, isFullAdmin(auth));
    },
  },
};

export default reviewResolver;
