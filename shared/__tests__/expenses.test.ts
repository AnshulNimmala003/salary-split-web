import { budgetStatus } from "../budget";
import {
  compareByDateDesc,
  findDuplicate,
  summarize,
  validateExpense,
  type Expense,
  type ExpenseInput,
} from "../expenses";

const TODAY = "2026-12-11";

function rupees(n: number) {
  return Math.round(n * 100);
}

/** A valid expense as stored (with its bucket). */
const valid: Omit<Expense, "id"> = {
  title: "Lunch",
  amount: rupees(250),
  category: "food",
  bucket: "essentials",
  date: "2026-12-01",
  description: null,
};

describe("validateExpense", () => {
  it("accepts a valid expense and tidies it up", () => {
    const result = validateExpense(
      { ...valid, title: "  Lunch  ", description: "   " },
      TODAY,
    );
    expect(result).toEqual({
      ok: true,
      value: { ...valid, title: "Lunch", description: null },
    });
  });

  it("uses the category's bucket unless the user picked one", () => {
    const { bucket: _bucket, ...noBucket } = valid;
    const shoes = { ...noBucket, title: "Shoes", category: "shopping" };
    const result = validateExpense(shoes, TODAY);
    expect(result.ok && result.value.bucket).toBe("guiltFree");
    expect(
      (() => {
        const r = validateExpense({ ...shoes, bucket: null }, TODAY);
        return r.ok && r.value.bucket;
      })(),
    ).toBe("guiltFree");
    // Shoes bought on EMI: the user's choice wins.
    const onEmi = validateExpense({ ...shoes, bucket: "emi" }, TODAY);
    expect(onEmi.ok && onEmi.value.bucket).toBe("emi");
    const unknown = validateExpense({ ...shoes, bucket: "holiday" }, TODAY);
    expect(unknown).toEqual({
      ok: false,
      errors: { bucket: "Pick one of the five buckets." },
    });
  });

  it("rejects an amount of zero or less", () => {
    for (const amount of [0, -100]) {
      const result = validateExpense({ ...valid, amount }, TODAY);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.amount).toMatch(/greater than zero/);
    }
  });

  it("rejects amounts with more than two decimal places or that are not numbers", () => {
    expect(validateExpense({ ...valid, amount: 12.5 }, TODAY).ok).toBe(false);
    expect(validateExpense({ ...valid, amount: "250" }, TODAY).ok).toBe(false);
    expect(validateExpense({ ...valid, amount: Number.NaN }, TODAY).ok).toBe(
      false,
    );
  });

  it("rejects an empty or spaces-only title", () => {
    for (const title of ["", "    ", undefined]) {
      const result = validateExpense({ ...valid, title }, TODAY);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.title).toBe("Enter a title.");
    }
  });

  it("rejects invalid, impossible and future dates", () => {
    for (const date of [
      "",
      "yesterday",
      "2026-02-30",
      "2026-13-01",
      "11-12-2026",
      "1999-12-31",
      "2026-12-12",
    ]) {
      expect(validateExpense({ ...valid, date }, TODAY).ok).toBe(false);
    }
    expect(validateExpense({ ...valid, date: "2024-02-29" }, TODAY).ok).toBe(
      true,
    );
    expect(validateExpense({ ...valid, date: TODAY }, TODAY).ok).toBe(true);
  });

  it("rejects unknown categories", () => {
    expect(validateExpense({ ...valid, category: "groceries" }, TODAY).ok).toBe(
      false,
    );
  });

  it("reports every invalid field at once", () => {
    const result = validateExpense({}, TODAY);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(Object.keys(result.errors).sort()).toEqual([
        "amount",
        "category",
        "date",
        "title",
      ]);
  });
});

describe("summarize", () => {
  it("shows zeros and no top category when there are no expenses", () => {
    const s = summarize([]);
    expect(s.total).toBe(0);
    expect(s.count).toBe(0);
    expect(s.topCategories).toEqual([]);
    expect(Object.values(s.byCategory).every((v) => v === 0)).toBe(true);
  });

  it("adds decimal amounts exactly", () => {
    // 0.1 + 0.2 is 0.30000000000000004 in floating point; in paise it is exactly 30.
    const s = summarize([
      { ...valid, id: 1, amount: rupees(0.1) },
      { ...valid, id: 2, amount: rupees(0.2) },
      { ...valid, id: 3, amount: rupees(99.99) },
    ]);
    expect(s.total).toBe(10_029);
  });

  it("reports every category tied for the highest spending", () => {
    const s = summarize([
      { ...valid, id: 1, category: "food", amount: 500 },
      { ...valid, id: 2, category: "travel", amount: 500 },
      { ...valid, id: 3, category: "bills", amount: 100 },
    ]);
    expect(s.topCategories).toEqual(["food", "travel"]);
  });
});

describe("ordering and duplicates", () => {
  it("lists the most recent date first, then the most recently added", () => {
    const list: Expense[] = [
      { ...valid, id: 1, date: "2026-12-01" },
      { ...valid, id: 2, date: "2026-12-05" },
      { ...valid, id: 3, date: "2026-12-01" },
    ];
    expect([...list].sort(compareByDateDesc).map((e) => e.id)).toEqual([
      2, 3, 1,
    ]);
  });

  it("spots the same expense entered twice, ignoring case and spaces", () => {
    const list: Expense[] = [{ ...valid, id: 7 }];
    expect(findDuplicate(list, { ...valid, title: " LUNCH " })?.id).toBe(7);
    expect(
      findDuplicate(list, { ...valid, amount: rupees(251) }),
    ).toBeUndefined();
    // Editing an expense must not flag the expense itself.
    expect(findDuplicate(list, valid, 7)).toBeUndefined();
  });
});

/** The brief's problem-solving challenge (section 5), step by step. */
describe("problem-solving challenge: ₹5,000 budget", () => {
  const budget = rupees(5000);
  let expenses: Expense[];

  beforeEach(() => {
    expenses = [
      {
        ...valid,
        id: 1,
        title: "Lunch",
        category: "food",
        amount: rupees(250),
      },
      {
        ...valid,
        id: 2,
        title: "Bus Pass",
        category: "travel",
        amount: rupees(800),
      },
      {
        ...valid,
        id: 3,
        title: "Movie",
        category: "entertainment",
        amount: rupees(350),
      },
      {
        ...valid,
        id: 4,
        title: "Groceries",
        category: "food",
        amount: rupees(1200),
      },
      {
        ...valid,
        id: 5,
        title: "Internet",
        category: "bills",
        amount: rupees(700),
      },
    ];
  });

  const state = () => {
    const s = summarize(expenses);
    return { ...s, status: budgetStatus(budget, s.total) };
  };

  it("starts at ₹3,300 spent, ₹1,700 left, Food highest", () => {
    const s = state();
    expect(s.total).toBe(rupees(3300));
    expect(s.status.remaining).toBe(rupees(1700));
    expect(s.byCategory).toEqual({
      food: rupees(1450),
      travel: rupees(800),
      shopping: 0,
      bills: rupees(700),
      entertainment: rupees(350),
      others: 0,
    });
    expect(s.topCategories).toEqual(["food"]);
    expect(s.status.level).toBe("ok");
  });

  it("scenario 1: lunch ₹250 -> ₹300 updates in place", () => {
    expenses = expenses.map((e) =>
      e.id === 1 ? { ...e, amount: rupees(300) } : e,
    );
    const s = state();
    expect(s.count).toBe(5);
    expect(s.total).toBe(rupees(3350));
    expect(s.status.remaining).toBe(rupees(1650));
    expect(s.byCategory.food).toBe(rupees(1500));
  });

  it("scenario 2: deleting the movie removes ₹350 from Entertainment", () => {
    expenses = expenses
      .map((e) => (e.id === 1 ? { ...e, amount: rupees(300) } : e))
      .filter((e) => e.id !== 3);
    const s = state();
    expect(s.count).toBe(4);
    expect(s.total).toBe(rupees(3000));
    expect(s.status.remaining).toBe(rupees(2000));
    expect(s.byCategory.entertainment).toBe(0);
    expect(s.topCategories).toEqual(["food"]);
  });

  it("scenario 3: adding ₹3,000 goes ₹1,000 over budget", () => {
    expenses = expenses
      .map((e) => (e.id === 1 ? { ...e, amount: rupees(300) } : e))
      .filter((e) => e.id !== 3);
    expenses.push({
      ...valid,
      id: 6,
      title: "Laptop repair",
      category: "others",
      amount: rupees(3000),
    });
    const s = state();
    expect(s.total).toBe(rupees(6000));
    expect(s.status.remaining).toBe(-rupees(1000));
    expect(s.status.level).toBe("over");
    expect(s.topCategories).toEqual(["others"]);
  });
});
