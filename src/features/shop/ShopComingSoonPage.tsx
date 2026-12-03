import { Link, useParams } from "react-router-dom";
import MainLayout from "../../components/MainLayout";

// A stand-in for the shop's pages (VITE_SHOP_V1) until each is built: the home (W2), a
// racket (W3) and the confirmation (W5) were; now only your orders (W6). Only reachable with the flag on.
export default function ShopComingSoonPage({ title }: { title: string }) {
  const { slug, id } = useParams();
  const detail = slug || id || null;
  return (
    <MainLayout>
      <section className="mx-auto max-w-xl px-4 py-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#8B5CF6]">Shop</p>
        <h1 className="mt-1 text-2xl font-semibold text-[#101828]">{title}</h1>
        {detail ? <p className="mt-1 text-sm text-[#667085]">{detail}</p> : null}
        <p className="mt-4 text-[#475467]">Coming soon.</p>
        <Link to="/" className="mt-6 inline-block font-semibold text-[#8B5CF6]">Back to home</Link>
      </section>
    </MainLayout>
  );
}
