import "./styles.css";
import "./finance.css";
import "./polish.css";
import "./workspace.css";
import "./sixpence.css";
import "./money-river.css";
import "./grok-dock.css";
import "../components/ui/dotted-dialog.css";

export const metadata = {
  title: "BachatCopilot",
  description: "Track your monthly budget, check quotes and split expenses in rupees.",
};

export default function RootLayout({ children }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
