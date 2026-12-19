import type { FdaResultDetailLevel } from "../../library/types";
import { ChoiceField } from "../SearchPanel";

const LEVELS: { value: FdaResultDetailLevel, label: string }[] = [
  { value: "package", label: "Packages" },
  { value: "product", label: "Products" },
];

/** The FDA results' detail level: a row per product or per package. */
export default function DetailLevelSelect({ level, onChange, disabled }: {
  level: FdaResultDetailLevel,
  onChange: (level: FdaResultDetailLevel) => void,
  /** No loaded products to show at either level. */
  disabled: boolean,
}) {
  return (
    <ChoiceField
      label="Show"
      color="primary"
      value={level}
      options={LEVELS}
      onChange={onChange}
      disabled={disabled}
    />
  );
}
