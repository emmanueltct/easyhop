import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Star, Trash2, MessageSquare } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface Review {
  id: string;
  user_id: string;
  rating: number;
  comment: string;
  created_at: string;
  user_name: string;
}

export default function ProductReviews({ productId }: { productId: string }) {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState("");
  const [rating, setRating] = useState(5);
  const [submitting, setSubmitting] = useState(false);

  const fetchReviews = async () => {
    setLoading(true);
    const { data } = await supabase.from("product_reviews").select("*").eq("product_id", productId).order("created_at", { ascending: false });
    const userIds = [...new Set((data || []).map((r: any) => r.user_id))];
    let nameMap: Record<string, string> = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabase.from("profiles").select("user_id, full_name").in("user_id", userIds);
      (profiles || []).forEach((p: any) => { nameMap[p.user_id] = p.full_name || "Anonymous"; });
    }
    setReviews((data || []).map((r: any) => ({ ...r, user_name: nameMap[r.user_id] || "Anonymous" })));
    setLoading(false);
  };

  useEffect(() => { fetchReviews(); }, [productId]);

  const handleSubmit = async () => {
    if (!user) { toast.error("Please sign in to leave a review"); return; }
    if (!comment.trim()) { toast.error("Please write a comment"); return; }
    setSubmitting(true);
    const { error } = await supabase.from("product_reviews").insert({
      product_id: productId, user_id: user.id, rating, comment: comment.trim(),
    });
    if (error) { toast.error("Failed to submit review"); setSubmitting(false); return; }
    toast.success("Review submitted!");
    setComment(""); setRating(5);
    setSubmitting(false);
    fetchReviews();
  };

  const handleDelete = async (id: string) => {
    await supabase.from("product_reviews").delete().eq("id", id);
    toast.success("Review deleted");
    fetchReviews();
  };

  const avgRating = reviews.length > 0 ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : "—";

  return (
    <div className="mt-12">
      <div className="flex items-center gap-3 mb-6">
        <MessageSquare className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-bold text-foreground">Reviews</h2>
        <span className="text-sm text-muted-foreground">({reviews.length}) • Avg: {avgRating} ⭐</span>
      </div>

      {user && (
        <div className="mb-6 rounded-xl border bg-card p-4">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-sm font-medium text-foreground">Your Rating:</span>
            {[1, 2, 3, 4, 5].map(s => (
              <button key={s} onClick={() => setRating(s)} className="transition-transform hover:scale-110">
                <Star className={`h-5 w-5 ${s <= rating ? "text-accent fill-accent" : "text-muted-foreground"}`} />
              </button>
            ))}
          </div>
          <Textarea value={comment} onChange={e => setComment(e.target.value)} placeholder="Share your experience..." rows={3} className="mb-3" />
          <Button onClick={handleSubmit} disabled={submitting} className="rounded-xl">
            {submitting ? "Submitting..." : "Submit Review"}
          </Button>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center"><div className="mx-auto h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
      ) : reviews.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No reviews yet. Be the first!</p>
      ) : (
        <div className="space-y-4">
          <AnimatePresence>
            {reviews.map((r, i) => (
              <motion.div key={r.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">{r.user_name}</span>
                      <div className="flex">
                        {[1, 2, 3, 4, 5].map(s => (
                          <Star key={s} className={`h-3.5 w-3.5 ${s <= r.rating ? "text-accent fill-accent" : "text-muted"}`} />
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</p>
                  </div>
                  {user?.id === r.user_id && (
                    <button onClick={() => handleDelete(r.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                  )}
                </div>
                <p className="mt-2 text-sm text-foreground">{r.comment}</p>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
