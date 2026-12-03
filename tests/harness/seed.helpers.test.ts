import User from "../../dataLayer/schema/User";
import Product from "../../dataLayer/schema/Product";
import Order from "../../dataLayer/schema/Order";
import Review from "../../dataLayer/schema/Review";
import WishList from "../../dataLayer/schema/WishList";
import {
  seedAdmin,
  seedOrder,
  seedProduct,
  seedReview,
  seedUser,
  seedWishList,
} from "../helpers/seed";

describe("seed helpers", () => {
  describe("seedAdmin", () => {
    it("creates an admin from the ADMIN_EMAIL env value", async () => {
      const admin = await seedAdmin();
      const stored = (await User.findById(admin._id).lean()) as any;

      expect(stored).not.toBeNull();
      expect(stored.role).toBe("admin");
      expect(stored.email).toBe(process.env.ADMIN_EMAIL);
    });
  });

  describe("seedUser", () => {
    it("creates a customer with the documented defaults", async () => {
      const user = await seedUser();
      const stored = (await User.findById(user._id).lean()) as any;

      expect(stored.firstName).toBe("Seed");
      expect(stored.lastName).toBe("User");
      expect(stored.email).toBe("seed.user@example.com");
      expect(stored.role).toBe("customer");
    });

    it("honours overrides, including the registered date", async () => {
      const registeredDate = new Date("2024-01-15T00:00:00.000Z");
      const user = await seedUser({
        firstName: "Grace",
        lastName: "Hopper",
        email: "grace@example.com",
        role: "admin",
        registeredDate,
      });
      const stored = (await User.findById(user._id).lean()) as any;

      expect(stored.firstName).toBe("Grace");
      expect(stored.lastName).toBe("Hopper");
      expect(stored.email).toBe("grace@example.com");
      expect(stored.role).toBe("admin");
      expect(stored.registeredDate.toISOString()).toBe(registeredDate.toISOString());
    });
  });

  describe("seedProduct", () => {
    it("creates a product with the documented defaults", async () => {
      const product = await seedProduct();
      const stored = (await Product.findById(product._id).lean()) as any;

      expect(stored.title).toBe("Classic Tee");
      expect(stored.slug).toBe("classic-tee");
      expect(stored.price).toBe(25);
      expect(stored.quantity).toBe(100);
      expect(stored.sku).toBe("TEE-001");
      expect(stored.category).toBe("apparel");
      expect(stored.stockStatus).toBe(true);
      expect(stored.featured).toBe(false);
      expect(stored.sizes).toEqual(["S", "M", "L"]);
      expect(stored.colors).toEqual(["BLACK", "WHITE"]);
      expect(stored.imgs).toHaveLength(1);
    });

    it("honours overrides", async () => {
      const product = await seedProduct({
        title: "Hoodie",
        slug: "hoodie",
        price: 80,
        featured: true,
        stockStatus: false,
      });
      const stored = (await Product.findById(product._id).lean()) as any;

      expect(stored.title).toBe("Hoodie");
      expect(stored.slug).toBe("hoodie");
      expect(stored.price).toBe(80);
      expect(stored.featured).toBe(true);
      expect(stored.stockStatus).toBe(false);
    });
  });

  describe("seedOrder", () => {
    it("creates a pending order with the documented defaults", async () => {
      const user = await seedUser();
      const product = await seedProduct();
      const order = await seedOrder({ userId: user.id, productId: product.id });
      const stored = (await Order.findById(order._id).lean()) as any;

      expect(stored.status).toBe("PENDING");
      expect(stored.currency).toBe("AUD");
      expect(stored.subTotal).toBe(100);
      expect(stored.tax).toBe(10);
      expect(stored.total).toBe(110);
      expect(stored.items).toHaveLength(1);
      expect(stored.items[0].quantity).toBe(2);
      expect(stored.items[0].unitPrice).toBe(50);
      expect(stored.items[0].productId.toString()).toBe(product.id);
      expect(stored.userId.toString()).toBe(user.id);
    });

    it("honours overrides", async () => {
      const user = await seedUser();
      const product = await seedProduct();
      const order = await seedOrder({
        userId: user.id,
        productId: product.id,
        status: "COMPLETED",
        orderNumber: "ORD-FIXED-1",
        subTotal: 40,
        tax: 4,
        total: 44,
      });
      const stored = (await Order.findById(order._id).lean()) as any;

      expect(stored.status).toBe("COMPLETED");
      expect(stored.orderNumber).toBe("ORD-FIXED-1");
      expect(stored.subTotal).toBe(40);
      expect(stored.tax).toBe(4);
      expect(stored.total).toBe(44);
    });

    it("rejects an order whose product id is not a valid ObjectId", async () => {
      const user = await seedUser();

      await expect(seedOrder({ userId: user.id, productId: "not-an-object-id" })).rejects.toThrow();
    });
  });

  describe("seedReview", () => {
    it("creates a five star review by default", async () => {
      const user = await seedUser();
      const product = await seedProduct();
      const review = await seedReview({ userId: user.id, productId: product.id });
      const stored = (await Review.findById(review._id).lean()) as any;

      expect(stored.rating).toBe(5);
      expect(stored.review).toBe("Great product.");
      expect(stored.userId.toString()).toBe(user.id);
      expect(stored.productId.toString()).toBe(product.id);
    });
  });

  describe("seedWishList", () => {
    it("puts the product in the user wish list", async () => {
      const user = await seedUser();
      const product = await seedProduct();
      const wishList = await seedWishList({ userId: user.id, productId: product.id });
      const stored = (await WishList.findById(wishList._id).lean()) as any;

      expect(stored.userId.toString()).toBe(user.id);
      expect(stored.products).toHaveLength(1);
      expect(stored.products[0].id.toString()).toBe(product.id);
    });
  });
});
