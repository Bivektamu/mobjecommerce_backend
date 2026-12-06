import { CreateProductArgs, EditProductArgs, InputId, MyContext, NoArgs } from "../../types";
import { requireAdmin } from "../../utilities/authGuards";
import {
  createProduct,
  deleteProduct,
  getProductById,
  getProducts,
  updateProduct,
} from "../../services/product.service";

const productResolver = {
  Query: {
    products: async (_parent: unknown, _args: NoArgs, _context: MyContext) => {
      return getProducts();
    },
    product: async (_parent: unknown, args: InputId, _context: MyContext) => {
      return getProductById(args.id);
    },
  },

  Mutation: {
    createProduct: async (_parent: unknown, args: CreateProductArgs, context: MyContext) => {
      requireAdmin(context);
      return createProduct(args.input);
    },

    editProduct: async (_parent: unknown, args: EditProductArgs, context: MyContext) => {
      requireAdmin(context);

      const { id, ...data } = args.input;
      return updateProduct(id, data);
    },

    deleteProduct: async (_parent: unknown, args: InputId, context: MyContext) => {
      requireAdmin(context);
      return deleteProduct(args.id);
    },
  },
};

export default productResolver;
