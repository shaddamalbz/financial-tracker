import * as React from "react";
import { createIcon, type IconComponent } from "../../ds";
import { CashIcon, ScaleIcon, SparkIcon, SwapIcon } from "./icons";

/* ==========================================================================
   Ink icons for categories, transaction kinds and prompts.
   Same 24-grid and round stroke as the ds icons, shown inside an inked
   "tile" (screentone-tinted square with a hard outline) so they sit in the
   Manga style instead of fighting it like glossy emoji did.
   ========================================================================== */

export const MealIcon = createIcon(
  "Meal",
  <>
    <path d="M3.5 12h17a8.5 7.5 0 0 1-17 0Z" />
    <path d="M14 3.5 11.5 10M19 4.5 14 10" />
  </>,
);
export const SnackIcon = createIcon(
  "Snack",
  <>
    <path d="M6.5 9h11l-1.3 11.1a1 1 0 0 1-1 .9H8.8a1 1 0 0 1-1-.9z" />
    <path d="M5.5 9h13M12.5 9l2-6h3" />
    <path d="M10 15.5h.01M13 17h.01M14 14h.01" />
  </>,
);
export const BasketIcon = createIcon(
  "Basket",
  <>
    <path d="M3 10h18l-1.8 9.2a1 1 0 0 1-1 .8H5.8a1 1 0 0 1-1-.8z" />
    <path d="M8 10l3-6M16 10l-3-6M9 14v3M12 14v3M15 14v3" />
  </>,
);
export const LaundryIcon = createIcon(
  "Laundry",
  <>
    <rect x="4" y="3" width="16" height="18" rx="2.5" />
    <circle cx="12" cy="13.5" r="4.5" />
    <path d="M7.5 6.5h.01M10.5 6.5h.01M9.5 14c1-1 2-1 3 0s2 1 3 0" />
  </>,
);
export const DateIcon = createIcon("Date", <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20Z" />);
export const ScooterIcon = createIcon(
  "Scooter",
  <>
    <circle cx="6" cy="17" r="2.5" />
    <circle cx="18" cy="17" r="2.5" />
    <path d="M8.5 17h6.5l2-6M15 5h2.5l1 6M4 13h7l2 4" />
  </>,
);
export const BagIcon = createIcon(
  "Bag",
  <>
    <path d="M5.5 8h13l-1 12.1a1 1 0 0 1-1 .9h-9a1 1 0 0 1-1-.9z" />
    <path d="M9 10V6.5a3 3 0 0 1 6 0V10" />
  </>,
);
export const HealthIcon = createIcon("Health", <path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z" />);
export const RoomIcon = createIcon(
  "Room",
  <>
    <path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5h-15a.5.5 0 0 1-.5-.5z" />
    <path d="M12.8 10.5 10.5 14h3l-2.3 3.5" />
  </>,
);
export const ParentsIcon = createIcon(
  "Parents",
  <>
    <path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5h-15a.5.5 0 0 1-.5-.5z" />
    <path d="M12 17.5s-3-1.8-3-4a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2.2-3 4-3 4Z" />
  </>,
);
export const FamilyIcon = createIcon(
  "Family",
  <>
    <circle cx="9" cy="8" r="3" />
    <path d="M3.5 20a5.5 5.5 0 0 1 11 0" />
    <path d="M16 5.5a2.5 2.5 0 1 1 0 5M17 13.5a4.5 4.5 0 0 1 3.5 5" />
  </>,
);
export const SubscriptionIcon = createIcon(
  "Subscription",
  <>
    <rect x="3" y="4.5" width="18" height="12.5" rx="2" />
    <path d="M10.5 8.5v4.5l3.8-2.25z" />
    <path d="M8 20.5h8" />
  </>,
);
export const BankIcon = createIcon(
  "Bank",
  <>
    <path d="M3 9.5 12 4l9 5.5z" />
    <path d="M5.5 10.5v6.5M10 10.5v6.5M14 10.5v6.5M18.5 10.5v6.5M3 20h18" />
  </>,
);
export const BoxIcon = createIcon(
  "Box",
  <>
    <path d="M4 8l8-4 8 4v8l-8 4-8-4z" />
    <path d="M4 8l8 4 8-4M12 12v8" />
  </>,
);
export const SalaryIcon = createIcon(
  "Salary",
  <>
    <rect x="3" y="7" width="18" height="11" rx="2" />
    <circle cx="12" cy="12.5" r="2.5" />
    <path d="M7 4h10M6.5 12.5h.01M17.5 12.5h.01" />
  </>,
);
export const GiftIcon = createIcon(
  "Gift",
  <>
    <rect x="4" y="9" width="16" height="11" rx="1" />
    <path d="M3 9h18M12 9v11M12 9S10.5 4 8 4.5 7.5 9 12 9ZM12 9s1.5-5 4-4.5S16.5 9 12 9Z" />
  </>,
);
export const PiggyIcon = createIcon(
  "Piggy",
  <>
    <path d="M4.5 11.5a7 6 0 0 1 12-4.2l3-1.3-.6 3.7a6 6 0 0 1 1.1 2.3H21v3h-1.6a7 6 0 0 1-2.4 2.6V20h-3v-1.6a8 8 0 0 1-3 0V20H8v-2.4a6.5 6 0 0 1-3.5-6.1Z" />
    <path d="M15 10.5h.01M10 7.5h3" />
  </>,
);
export const BroomIcon = createIcon(
  "Broom",
  <>
    <path d="M17 3 12.5 11.5" />
    <path d="M8 11.5h9l1 2.5c-.5 3-2 5.5-4 7H6c-1.5-1.5-2-3.5-2-6z" />
    <path d="M9 16l-.5 4.5M13 16l-.5 4.5" />
  </>,
);
export const SaveIcon = createIcon(
  "Save",
  <>
    <path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" />
    <path d="M8 4v4.5h7V4M8 20v-6h8v6" />
  </>,
);
export const ReceiptIcon = createIcon(
  "Receipt",
  <>
    <path d="M6 3h12v18l-2.5-1.7L13 21l-2.5-1.7L8 21l-2-1.4z" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </>,
);
export const MagnifyIcon = createIcon(
  "Magnify",
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </>,
);
export const InboxIcon = createIcon(
  "Inbox",
  <>
    <path d="M3 13.5 5.5 5h13l2.5 8.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
    <path d="M3 13.5h5l1.5 2.5h5l1.5-2.5h5" />
  </>,
);

export const BulbIcon = createIcon(
  "Bulb",
  <>
    <path d="M9 17.5h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2v1.5h5V16c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" />
    <path d="M12 7.5 10.5 10.5h3L12 13.5" />
  </>,
);
export const CardIcon = createIcon(
  "Card",
  <>
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
    <path d="M2.5 9.5h19M6 15h4" />
  </>,
);
export const MoneyBackIcon = createIcon(
  "MoneyBack",
  <>
    <path d="M9 4 5 8l4 4" />
    <path d="M5 8h9a5.5 5.5 0 0 1 0 11H8" />
    <circle cx="13.5" cy="13.5" r="2.25" />
  </>,
);

/* --------------------------------------------------------------------------
   Category → icon + tile tone. Tones are the pastel "screentone" fills
   defined in app.css (--tile-1 … --tile-6), each with an ink outline.
   -------------------------------------------------------------------------- */

export type Tone = 1 | 2 | 3 | 4 | 5 | 6;

const CATEGORY_ICON: Record<string, [IconComponent, Tone]> = {
  meals: [MealIcon, 6],
  snacks: [SnackIcon, 1],
  groceries: [BasketIcon, 3],
  laundry: [LaundryIcon, 4],
  dates: [DateIcon, 1],
  transport: [ScooterIcon, 2],
  shopping: [BagIcon, 5],
  health: [HealthIcon, 3],
  household: [BulbIcon, 2],
  reimbursement: [MoneyBackIcon, 3],
  home: [RoomIcon, 4],
  parents: [ParentsIcon, 6],
  family: [FamilyIcon, 5],
  subscriptions: [SubscriptionIcon, 1],
  fees: [BankIcon, 2],
  cash: [CashIcon, 3],
  other: [BoxIcon, 5],
  salary: [SalaryIcon, 3],
  bonus: [GiftIcon, 2],
  "income-other": [SparkIcon, 2],
};

export function categoryIcon(id: string | undefined): [IconComponent, Tone] {
  return CATEGORY_ICON[id ?? ""] ?? [BoxIcon, 5];
}

/** The inked square an icon sits in. */
export function IconTile({ icon: Icon, tone, size = "md", className }: { icon: IconComponent; tone: Tone; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span className={`icon-tile${className ? ` ${className}` : ""}`} data-tone={tone} data-size={size} aria-hidden="true">
      <Icon />
    </span>
  );
}

export function CategoryTile({ id, size }: { id: string | undefined; size?: "sm" | "md" | "lg" }) {
  const [icon, tone] = categoryIcon(id);
  return <IconTile icon={icon} tone={tone} size={size} />;
}

/** Small inline icon for chips (no tile). */
export function CategoryGlyph({ id }: { id: string }) {
  const [Icon] = categoryIcon(id);
  return React.createElement(Icon, { className: "chip-icon", "aria-hidden": true });
}

export { SwapIcon, ScaleIcon };
