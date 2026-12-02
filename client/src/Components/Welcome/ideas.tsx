import type { SvgIconComponent } from "@mui/icons-material";
import type { ReactNode } from "react";
import AttachMoneyIcon from "@mui/icons-material/AttachMoney";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import FilterListIcon from "@mui/icons-material/FilterList";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import ScaleOutlined from "@mui/icons-material/ScaleOutlined";
import TimelineIcon from "@mui/icons-material/Timeline";
import type { HelpTopicId } from "../../library/help";

// The first two cards say where the data comes from: NADAC, which a visitor who knows the benchmark can skip, then
// why the FDA data is there. The middle cards explain how to read the prices, and the last puts it together in a
// worked comparison. Control names are bold, as in Help.
export const IDEAS: { title: string, text: ReactNode, link: string, topic: HelpTopicId, Icon: SvgIconComponent }[] = [
  {
    title: "Where NADAC comes from",
    text: "Retail pharmacies voluntarily submit purchase invoices to a monthly survey for the Centers for Medicare & Medicaid Services (CMS). CMS publishes the National Average Drug Acquisition Cost (NADAC) each week, and new price files are automatically added to this app.",
    link: "What is NADAC?",
    topic: "nadac",
    Icon: AttachMoneyIcon
  },
  {
    title: "Find prices more easily with FDA data",
    text: <>NADAC identifies each package only by its NDC and a short description. The FDA’s National Drug Code Directory adds each package’s dosage form, strength, route, and labeler, so in <strong>FDA search</strong> you can narrow results by any of them under <strong>More filters</strong>, and choose <strong>Products</strong> under <strong>Show</strong> to see packages grouped into products.</>,
    link: "The FDA directory",
    topic: "the-fda-directory",
    Icon: FilterListIcon
  },
  {
    title: "See when the price changed",
    text: <>Choose <strong>All</strong> under <strong>NADAC price dates</strong> to see the history back to 2022. Notable price changes are listed when a package’s price moved 10% or more. Scan your search results to list other price changes.</>,
    link: "Price changes",
    topic: "price-changes",
    Icon: TimelineIcon
  },
  {
    title: "Prices are per unit",
    text: "Each price estimates what a pharmacy pays per unit, such as a tablet, milliliter, or gram. Convert your own figure to the same unit before you compare. A patient’s bill depends on the pharmacy’s retail price, insurance coverage, and any discounts.",
    link: "What the prices mean",
    topic: "what-the-prices-mean",
    Icon: ScaleOutlined
  },
  {
    title: "Products and packages",
    text: "A product is one drug at one strength and in one form from one labeler, and its packages are the sizes and containers it comes in. Compare packages to check whether a tablet costs the same per tablet in every bottle size.",
    link: "More about products and packages",
    topic: "ndcs-products-and-packages",
    Icon: Inventory2Outlined
  },
  {
    title: "Compare two drugs",
    text: <>Your plan’s PBM report shows different ingredient costs for Mounjaro and Zepbound. Does NADAC show a similar gap? In <strong>FDA search</strong>, enter tirzepatide as the <strong>Generic name</strong>, select a 5 mg pen of each, and choose <strong>Line</strong>. Pin the chart to keep its data and dates when you search again, so you can add other drugs to the comparison.</>,
    link: "Things to try",
    topic: "things-to-try",
    Icon: CompareArrowsIcon
  },
];
