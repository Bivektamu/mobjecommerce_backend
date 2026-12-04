import Product from "../../dataLayer/schema/Product";
import uploadImage from "../../utilities/uploadImage";
import {
  CreateProductArgs,
  EditProductArgs,
  ErrorCode,
  InputId,
  MyContext,
  NoArgs,
  ProductImageUrl,
  UploadedProductImage,
} from "../../types";
import deleteImages from "../../utilities/deleteImages";
import { requireAdmin } from "../../utilities/authGuards";
import gqlError from "../../utilities/graphQLError";

const productResolver = {
  Query: {
    products: async (_parent: unknown, _args: NoArgs, _context: MyContext) => {
      const products = await Product.find();
      return products;
    },
    product: async (_parent: unknown, args: InputId, _context: MyContext) => {
      const id = args.id;
      const findproduct = await Product.findById(id);
      return findproduct;
    },
  },

  Mutation: {
    createProduct: async (_parent: unknown, args: CreateProductArgs, context: MyContext) => {
      requireAdmin(context);

      const {
        title,
        slug,
        description,
        colors,
        sizes,
        price,
        category,
        quantity,
        sku,
        stockStatus,
        featured,
        imgs,
      } = args.input;

      const productExists = await Product.findOne({ slug: slug.toLowerCase() });
      if (productExists) {
        throw gqlError("Product already exists", ErrorCode.ALREADY_EXISTS);
      }

      const folder = `${process.env.NODE_ENV}/products/${category}/`;

      const uploadPromises = imgs.map((item) => uploadImage(item, slug, folder));
      const newImgs = await Promise.all(uploadPromises);

      const newProduct = new Product({
        title,
        slug,
        description,
        colors,
        sizes,
        price,
        quantity,
        category,
        sku,
        stockStatus,
        featured,
        imgs: newImgs,
      });

      return await newProduct.save();
    },

    editProduct: async (_parent: unknown, args: EditProductArgs, context: MyContext) => {
      requireAdmin(context);

      const {
        title,
        slug,
        description,
        colors,
        sizes,
        price,
        category,
        quantity,
        sku,
        stockStatus,
        featured,
        newImgs,
        oldImgs,
        id,
      } = args.input;

      const productExists = await Product.findById(id);
      if (!productExists) {
        throw gqlError("Product not found", ErrorCode.NOT_FOUND);
      }

      let toUpdateImgs: Array<ProductImageUrl | UploadedProductImage | undefined> = [...oldImgs];

      // Loop through old images and keep only the ones that are still in the product
      if (productExists.imgs.length > oldImgs.length) {
        const imgToDelete = productExists.imgs
          .filter((img) => oldImgs.findIndex((oldImg) => oldImg.id === img.id) < 0)
          .map((img) => img.url);
        deleteImages(imgToDelete);
      }

      if (newImgs.length > 0) {
        const folder = `${process.env.NODE_ENV}/products/${category}/`;
        const uploadPromises = newImgs.map((item) => uploadImage(item, slug, folder));
        const uploadedImgs = await Promise.all(uploadPromises);
        toUpdateImgs = [...toUpdateImgs, ...uploadedImgs];
      }

      const updatedProduct = await Product.findByIdAndUpdate(
        id,
        {
          title,
          slug,
          description,
          colors,
          sizes,
          price,
          category,
          quantity,
          sku,
          stockStatus,
          featured,
          imgs: toUpdateImgs,
        },
        { new: true },
      );
      return updatedProduct;
    },

    // Delete Product Mutation
    deleteProduct: async (_parent: unknown, args: InputId, context: MyContext) => {
      requireAdmin(context);

      const { id } = args;

      const product = await Product.findById(id);
      if (product) {
        const imgstoDelete = product.imgs.map((img) => img.url);

        deleteImages(imgstoDelete);

        const deletedProduct = await Product.findByIdAndDelete(id);
        if (deletedProduct) {
          return {
            success: true,
          };
        }
      }
    },
  },
};

export default productResolver;
