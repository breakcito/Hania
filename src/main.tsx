import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { MantineProvider, createTheme } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { Notifications } from "@mantine/notifications";
import { NavigationProgress } from "@mantine/nprogress";
import "./index.css";
import { App } from "./App";
import { setupSmartNotifications } from "./utils/notify";
import { preloadSunatSounds } from "./utils/sounds";

setupSmartNotifications();
preloadSunatSounds();

const theme = createTheme({
  fontFamily: "Roboto, Google Sans, sans-serif",
  fontFamilyMonospace: "JetBrains Mono, Courier, monospace",
  headings: { fontFamily: "Inter, Outfit, sans-serif" },
  primaryColor: "teal",
  defaultRadius: "md",
  components: {
    TextInput: { defaultProps: { size: "xs" } },
    Select: { defaultProps: { size: "xs" } },
    NumberInput: { defaultProps: { size: "xs" } },
    Textarea: { defaultProps: { size: "xs" } },
    PasswordInput: { defaultProps: { size: "xs" } },
    Autocomplete: { defaultProps: { size: "xs" } },
    MultiSelect: { defaultProps: { size: "xs" } },
    FileInput: { defaultProps: { size: "xs" } },
    DateInput: { defaultProps: { size: "xs" } },
  },
  colors: {
    amber: [
      "#FFFBEB",
      "#FEF3C7",
      "#FDE68A",
      "#FCD34D",
      "#FBBF24",
      "#F59E0B",
      "#D97706",
      "#B45309",
      "#92400E",
      "#78350F",
    ],
  },
});

createRoot(document.getElementById("root")!).render(
  <MantineProvider defaultColorScheme="light" theme={theme}>
    <ModalsProvider>
      <NavigationProgress color="amber" size={4} />
      <Notifications position="top-right" />
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ModalsProvider>
  </MantineProvider>,
);
