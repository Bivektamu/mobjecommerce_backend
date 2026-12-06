import Order from "../../dataLayer/schema/Order";
import { SeedOrderOptions, seedOrder, seedProduct, seedUser } from "../helpers/seed";
import {
  getOrderAnalytics,
  getSalesAnalytics,
  getUserAnalytics,
} from "../../services/analytics.service";

const DAY = 24 * 60 * 60 * 1000;

async function seedOrderAt(options: SeedOrderOptions, createdAt: Date) {
  const order = await seedOrder(options);
  await Order.collection.updateOne({ _id: order._id }, { $set: { createdAt } });
  return order;
}

describe("analytics service", () => {
  it("computes sales and order change across the two windows", async () => {
    const user = await seedUser({ email: "analytics.owner@example.com" });
    const product = await seedProduct({ slug: "analytics-service-product" });

    const now = new Date();
    const currentDate = new Date(now.getTime() - 5 * DAY);
    const previousDate = new Date(now.getTime() - 40 * DAY);

    await seedOrderAt(
      {
        userId: user.id,
        productId: product.id,
        status: "COMPLETED",
        subTotal: 150,
        tax: 0,
        total: 150,
        orderNumber: "ORD-AN-CURRENT-1",
      },
      currentDate,
    );
    await seedOrderAt(
      {
        userId: user.id,
        productId: product.id,
        status: "COMPLETED",
        subTotal: 100,
        tax: 0,
        total: 100,
        orderNumber: "ORD-AN-CURRENT-2",
      },
      currentDate,
    );
    await seedOrderAt(
      {
        userId: user.id,
        productId: product.id,
        status: "COMPLETED",
        subTotal: 100,
        tax: 0,
        total: 100,
        orderNumber: "ORD-AN-PREVIOUS",
      },
      previousDate,
    );

    const sales = await getSalesAnalytics();
    expect(sales.sales).toBe(250);
    expect(sales.changeInSales).toBe(150);

    const orders = await getOrderAnalytics();
    expect(orders.orders).toBe(2);
    expect(orders.changeInOrders).toBe(100);
  });

  it("falls back to 100 when the previous window is empty", async () => {
    const user = await seedUser({ email: "analytics.empty.previous@example.com" });
    const product = await seedProduct({ slug: "analytics-empty-previous" });

    await seedOrderAt(
      {
        userId: user.id,
        productId: product.id,
        status: "COMPLETED",
        subTotal: 80,
        tax: 0,
        total: 80,
        orderNumber: "ORD-AN-ONLY",
      },
      new Date(),
    );

    const sales = await getSalesAnalytics();
    expect(sales.sales).toBe(80);
    expect(sales.changeInSales).toBe(100);

    const orders = await getOrderAnalytics();
    expect(orders.orders).toBe(1);
    expect(orders.changeInOrders).toBe(100);
  });

  it("counts new users in the current window", async () => {
    await seedUser({ email: "analytics.user.one@example.com" });
    await seedUser({ email: "analytics.user.two@example.com" });

    const users = await getUserAnalytics();
    expect(users.users).toBe(2);
    expect(users.changeInUsers).toBe(100);
  });
});
