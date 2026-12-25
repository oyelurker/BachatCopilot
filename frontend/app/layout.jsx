import "./styles.css";

export const metadata = {
  title: "BachatCopilot",
  description: "Check the quote before you say yes.",
};

export default function RootLayout({ children }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
