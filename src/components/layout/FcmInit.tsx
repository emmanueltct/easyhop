import { useFcm } from "@/hooks/useFcm";

// Mounted once at app root: auto-syncs FCM token after login when permission is granted,
// and listens for foreground messages (toasts).
const FcmInit = () => {
  useFcm();
  return null;
};

export default FcmInit;
