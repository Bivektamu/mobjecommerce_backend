import Product from "../dataLayer/schema/Product";
import {
  CreateProductData,
  ErrorCode,
  ProductImageUrl,
  UpdateProductData,
  UploadedProductImage,
} from "../types";
import deleteImages from "../utilities/deleteImages";
import uploadImage from "../utilities/uploadImage";
import gqlError from "../utilities/graphQLError";

type ProductDocument = InstanceType<typeof Product>;

export async function getProducts(): Promise<ProductDocument[]> {
  return Product.find();
}

export async function getProductById(id?: string): Promise<ProductDocument | null> {
  return Product.findById(id);
}

export async function createProduct(data: CreateProductData): Promise<ProductDocument> {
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
  } = data;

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

  return newProduct.save();
}

export async function updateProduct(
  id: string,
  data: UpdateProductData,
): Promise<ProductDocument | null> {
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
  } = data;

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

  return Product.findByIdAndUpdate(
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
}

export async function deleteProduct(id?: string): Promise<{ success: true } | undefined> {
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

  return undefined;
}
