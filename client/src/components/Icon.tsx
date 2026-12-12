import type { BucketId } from '@salary-split/shared/buckets';
import { BUCKETS } from '@salary-split/shared/buckets';
import { CATEGORIES, type CategoryId } from '@salary-split/shared/categories';
import {
  mdiBus,
  mdiChartLine,
  mdiCreditCardOutline,
  mdiDotsHorizontalCircleOutline,
  mdiFoodForkDrink,
  mdiHomeOutline,
  mdiMovieOpen,
  mdiPartyPopper,
  mdiReceiptText,
  mdiShopping,
  mdiTarget,
} from '@mdi/js';

/** An SVG icon from Material Design Icons; it takes the current text colour. */
export function Icon({ path, size = 20, label }: { path: string; size?: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ flexShrink: 0 }}>
      <path d={path} />
    </svg>
  );
}

const CATEGORY_ICONS: Record<CategoryId, string> = {
  food: mdiFoodForkDrink,
  travel: mdiBus,
  shopping: mdiShopping,
  bills: mdiReceiptText,
  entertainment: mdiMovieOpen,
  others: mdiDotsHorizontalCircleOutline,
};

const BUCKET_ICONS: Record<BucketId, string> = {
  essentials: mdiHomeOutline,
  guiltFree: mdiPartyPopper,
  emi: mdiCreditCardOutline,
  shortTerm: mdiTarget,
  longTerm: mdiChartLine,
};

/** The glyph in its colour on a soft tint of the same colour (works in light and dark mode). */
function Tile({ path, color, size }: { path: string; color: string; size: number }) {
  return (
    <span
      className="icon-tile"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        color,
        background: `color-mix(in srgb, ${color} 15%, transparent)`,
      }}>
      <Icon path={path} size={Math.round(size * 0.5)} />
    </span>
  );
}

export function CategoryIcon({ category, size = 44 }: { category: CategoryId; size?: number }) {
  return <Tile path={CATEGORY_ICONS[category]} color={CATEGORIES[category].color} size={size} />;
}

export function BucketIcon({ bucket, size = 32 }: { bucket: BucketId; size?: number }) {
  return <Tile path={BUCKET_ICONS[bucket]} color={BUCKETS[bucket].color} size={size} />;
}
