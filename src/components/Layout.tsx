import { Outlet, ScrollRestoration, useNavigation } from "react-router";
import { Navbar, TabBar } from "./Navbar";
import { Footer } from "./Footer";

export function Layout() {
  const navigation = useNavigation();

  return (
    <div className="flex min-h-svh flex-col pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0">
      <a
        href="#main"
        className="fixed left-4 top-3 z-[70] -translate-y-24 rounded-full bg-screen px-4 py-2 text-sm font-semibold text-velvet transition focus:translate-y-0"
      >
        Skip to content
      </a>

      {/* A thin beam of projector light while the next page's code loads. */}
      <div
        aria-hidden="true"
        className={`fixed inset-x-0 top-0 z-[60] h-0.5 origin-left bg-bulb shadow-[0_0_12px_var(--color-bulb)] transition-transform duration-700 ease-out-expo ${
          navigation.state === "loading" ? "scale-x-75" : "scale-x-0"
        }`}
      />

      <Navbar />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <TabBar />

      {/* Remember scroll per URL, so a fresh load never inherits another page's position. */}
      <ScrollRestoration getKey={(location) => location.pathname + location.search} />
    </div>
  );
}
