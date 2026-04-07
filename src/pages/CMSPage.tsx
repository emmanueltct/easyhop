import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileNav from "@/components/layout/MobileNav";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";

const CMSPage = () => {
  const { slug } = useParams();
  const [page, setPage] = useState<{ title: string; content: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    supabase.from("cms_pages").select("title, content").eq("slug", slug).maybeSingle().then(({ data }) => {
      setPage(data as any);
      setLoading(false);
    });
  }, [slug]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-3xl">
        {loading ? (
          <div className="py-20 flex justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
        ) : !page ? (
          <div className="py-20 text-center text-muted-foreground">Page not found</div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <h1 className="text-3xl font-bold text-foreground mb-6">{page.title}</h1>
            <div className="prose prose-sm max-w-none text-foreground" dangerouslySetInnerHTML={{ __html: page.content }} />
          </motion.div>
        )}
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
};

export default CMSPage;
