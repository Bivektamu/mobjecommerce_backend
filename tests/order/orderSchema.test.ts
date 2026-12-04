import mongoose from "mongoose";
import Order from "../../dataLayer/schema/Order";
import { seedOrder, seedProduct, seedUser } from "../helpers/seed";

async function createOrder() {
  const user = await seedUser({ email: "schema.order@example.com" });
  const product = await seedProduct({ slug: "schema-order-product" });

  return seedOrder({
    userId: user.id,
    productId: product.id,
    orderNumber: "ORD-SCHEMA-1",
  });
}

describe("Order schema", () => {
  it("casts string item product ids to ObjectIds", async () => {
    const product = await seedProduct({ slug: "cast-product" });
    const user = await seedUser({ email: "cast.order@example.com" });

    const order = await seedOrder({
      userId: user.id,
      productId: product.id,
      orderNumber: "ORD-CAST-1",
    });

    expect(order.items[0].productId).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(order.items[0].productId.toString()).toBe(product.id);
  });

  it("stores a refund with a createdAt date and no createdAd field", async () => {
    const order = await createOrder();
    const refundDate = new Date("2026-01-02T03:04:05.000Z");

    const updated = await Order.findByIdAndUpdate(
      order._id,
      { $push: { refunds: { refundId: "re_schema_1", amount: 42, createdAt: refundDate } } },
      { new: true },
    );

    const rawRefund = updated?.toObject().refunds?.[0] as Record<string, unknown> | undefined;

    expect(updated?.refunds).toHaveLength(1);
    expect(updated?.refunds?.[0]?.createdAt).toEqual(refundDate);
    expect(rawRefund?.createdAd).toBeUndefined();
  });

  it("defaults a pushed refund createdAt to the current date", async () => {
    const order = await createOrder();

    const updated = await Order.findByIdAndUpdate(
      order._id,
      { $push: { refunds: { refundId: "re_schema_2", amount: 7 } } },
      { new: true },
    );

    expect(updated?.refunds?.[0]?.createdAt).toBeInstanceOf(Date);
  });

  it("keeps items and refunds as arrays", async () => {
    const order = await createOrder();

    expect(Array.isArray(order.items)).toBe(true);
    expect(Array.isArray(order.refunds)).toBe(true);
  });
});
