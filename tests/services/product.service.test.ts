import type { FileUpload } from "graphql-upload-ts";
import { seedProduct } from "../helpers/seed";
import {
  createProduct,
  deleteProduct,
  getProductById,
  getProducts,
  updateProduct,
} from "../../services/product.service";
import {
  Color,
  CreateProductData,
  ErrorCode,
  InputProductImg,
  ProductImageUrl,
  Size,
  UpdateProductData,
} from "../../types";
import deleteImages from "../../utilities/deleteImages";
import uploadImage from "../../utilities/uploadImage";

jest.mock("../../utilities/uploadImage", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("../../utilities/deleteImages", () => ({
  __esModule: true,
  default: jest.fn(),
}));

const uploadImageMock = uploadImage as unknown as jest.Mock;
const deleteImagesMock = deleteImages as unknown as jest.Mock;

const UPLOADED_URL = "https://aws-test-bucket.s3.amazonaws.com/uploaded.jpg";

function makeImg(name: string): InputProductImg {
  return { img: Promise.resolve({} as unknown as FileUpload), _id: name };
}

function makeCreateData(overrides: Partial<CreateProductData> = {}): CreateProductData {
  return {
    title: "Service Tee",
    slug: "service-tee",
    description: "A tee for the service tests.",
    colors: [Color.BLACK],
    sizes: [Size.M],
    price: 20,
    quantity: 15,
    category: "apparel",
    sku: "SVC-TEE-001",
    stockStatus: true,
    featured: false,
    imgs: [makeImg("create-img-1"), makeImg("create-img-2")],
    ...overrides,
  };
}

function makeUpdateData(overrides: Partial<UpdateProductData> = {}): UpdateProductData {
  return {
    title: "Service Tee",
    slug: "service-tee",
    description: "A tee for the service tests.",
    colors: [Color.BLACK],
    sizes: [Size.M],
    price: 20,
    quantity: 15,
    category: "apparel",
    sku: "SVC-TEE-001",
    stockStatus: true,
    featured: false,
    oldImgs: [],
    newImgs: [],
    ...overrides,
  };
}

function toOldImgs(imgs: { id: string; url: string }[]): ProductImageUrl[] {
  return imgs.map((img) => ({ id: img.id, url: img.url }));
}

describe("product service", () => {
  beforeEach(() => {
    uploadImageMock.mockReset();
    deleteImagesMock.mockReset();
    uploadImageMock.mockResolvedValue({ url: UPLOADED_URL });
  });

  it("lists every product", async () => {
    await seedProduct({ slug: "list-product-one" });
    await seedProduct({ slug: "list-product-two" });

    const products = await getProducts();

    expect(products).toHaveLength(2);
  });

  it("returns a product by id", async () => {
    const product = await seedProduct({ slug: "lookup-product", title: "Lookup Tee" });

    const found = await getProductById(product.id);

    expect(found).toMatchObject({ title: "Lookup Tee", slug: "lookup-product" });
  });

  it("returns null for an unknown product id", async () => {
    await expect(getProductById("000000000000000000000000")).resolves.toBeNull();
  });

  it("creates a product and uploads each image into the environment folder", async () => {
    await seedProduct({ slug: "unrelated-product" });
    const data = makeCreateData();

    const created = await createProduct(data);

    expect(uploadImageMock).toHaveBeenCalledTimes(2);
    const folder = `${process.env.NODE_ENV}/products/apparel/`;
    expect(uploadImageMock).toHaveBeenNthCalledWith(1, data.imgs[0], "service-tee", folder);
    expect(uploadImageMock).toHaveBeenNthCalledWith(2, data.imgs[1], "service-tee", folder);

    expect(created.title).toBe("Service Tee");
    expect(created.price).toBe(20);
    expect(created.imgs).toHaveLength(2);
    expect(created.imgs.map((img) => img.url)).toEqual([UPLOADED_URL, UPLOADED_URL]);

    const stored = await getProductById(created.id);
    expect(stored?.imgs).toHaveLength(2);
  });

  it("rejects a duplicate slug regardless of case", async () => {
    await seedProduct({ slug: "classic-tee" });

    let caught: unknown;
    try {
      await createProduct(makeCreateData({ slug: "Classic-Tee" }));
    } catch (error) {
      caught = error;
    }

    const gqlError = caught as { message?: string; extensions?: { code?: string } };
    expect(gqlError.message).toBe("Product already exists");
    expect(gqlError.extensions?.code).toBe(ErrorCode.ALREADY_EXISTS);
    expect(uploadImageMock).not.toHaveBeenCalled();
  });

  it("rejects an update for an unknown product", async () => {
    let caught: unknown;
    try {
      await updateProduct("000000000000000000000000", makeUpdateData());
    } catch (error) {
      caught = error;
    }

    const gqlError = caught as { message?: string; extensions?: { code?: string } };
    expect(gqlError.message).toBe("Product not found");
    expect(gqlError.extensions?.code).toBe(ErrorCode.NOT_FOUND);
  });

  it("keeps the current images untouched when none are dropped or added", async () => {
    const product = await seedProduct({
      slug: "stable-product",
      imgs: [{ url: "https://example.com/one.jpg" }, { url: "https://example.com/two.jpg" }],
    });
    const oldImgs = toOldImgs(product.imgs.map((img) => ({ id: img.id, url: img.url })));

    const updated = await updateProduct(product.id, makeUpdateData({ oldImgs }));

    expect(uploadImageMock).not.toHaveBeenCalled();
    expect(deleteImagesMock).not.toHaveBeenCalled();
    expect(updated?.imgs).toHaveLength(2);
    expect(updated?.imgs.map((img) => img.url)).toEqual([
      "https://example.com/one.jpg",
      "https://example.com/two.jpg",
    ]);
  });

  it("deletes the dropped images when fewer old images are kept", async () => {
    const product = await seedProduct({
      slug: "pruned-product",
      imgs: [{ url: "https://example.com/keep.jpg" }, { url: "https://example.com/drop.jpg" }],
    });
    const kept = { id: product.imgs[0].id, url: "https://example.com/keep.jpg" };

    const updated = await updateProduct(product.id, makeUpdateData({ oldImgs: [kept] }));

    expect(deleteImagesMock).toHaveBeenCalledWith(["https://example.com/drop.jpg"]);
    expect(uploadImageMock).not.toHaveBeenCalled();
    expect(updated?.imgs).toHaveLength(1);
    expect(updated?.imgs[0].url).toBe("https://example.com/keep.jpg");
  });

  it("uploads new images and appends them to the kept ones", async () => {
    const product = await seedProduct({
      slug: "growing-product",
      imgs: [{ url: "https://example.com/keep.jpg" }],
    });
    const kept = { id: product.imgs[0].id, url: "https://example.com/keep.jpg" };
    const newImg = makeImg("new-img-1");
    const data = makeUpdateData({ oldImgs: [kept], newImgs: [newImg] });

    const updated = await updateProduct(product.id, data);

    expect(deleteImagesMock).not.toHaveBeenCalled();
    expect(uploadImageMock).toHaveBeenCalledTimes(1);
    expect(uploadImageMock).toHaveBeenCalledWith(
      newImg,
      "service-tee",
      `${process.env.NODE_ENV}/products/apparel/`,
    );
    expect(updated?.imgs).toHaveLength(2);
    expect(updated?.imgs.map((img) => img.url)).toEqual([
      "https://example.com/keep.jpg",
      UPLOADED_URL,
    ]);
  });

  it("deletes a product and removes its images from storage", async () => {
    const product = await seedProduct({
      slug: "doomed-product",
      imgs: [{ url: "https://example.com/gone.jpg" }],
    });

    const result = await deleteProduct(product.id);

    expect(result).toEqual({ success: true });
    expect(deleteImagesMock).toHaveBeenCalledWith(["https://example.com/gone.jpg"]);
    await expect(getProductById(product.id)).resolves.toBeNull();
  });

  it("returns undefined when deleting an unknown product and touches no storage", async () => {
    const result = await deleteProduct("000000000000000000000000");

    expect(result).toBeUndefined();
    expect(deleteImagesMock).not.toHaveBeenCalled();
  });
});
