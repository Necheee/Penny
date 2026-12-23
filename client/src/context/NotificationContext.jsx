import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';

const NotificationContext = createContext();

const parseStoredArray = (key) => {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [sessionExpired, setSessionExpired] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setHasUnreadNotifications(false);
      setUnreadCount(0);
      setSessionExpired(false);
      return;
    }

    try {
      const userEmail = (user.email || '').toLowerCase().trim();
      const userFullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
      const userId = user.id || '';
      const token = localStorage.getItem('penny_customer_token');

      if (!token) {
        setSessionExpired(true);
        return;
      }

      let gotUnauthorized = false;

      // 1. Fetch cloud notifications state (seen & dismissed)
      let cloudDismissed = [];
      let cloudSeen = [];
      try {
        const stateRes = await fetch(`/api/auth/notifications-state?email=${encodeURIComponent(userEmail)}&userId=${encodeURIComponent(userId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (stateRes.status === 401) {
          gotUnauthorized = true;
        } else if (stateRes.ok) {
          const stateData = await stateRes.json();
          cloudDismissed = Array.isArray(stateData.dismissedNotifications) ? stateData.dismissedNotifications : [];
          cloudSeen = Array.isArray(stateData.seenNotifications) ? stateData.seenNotifications : [];
          if (cloudDismissed.length > 0) {
            const currentLocal = parseStoredArray('penny_dismissed_notifications');
            const merged = Array.from(new Set([...currentLocal, ...cloudDismissed]));
            try {
              localStorage.setItem('penny_dismissed_notifications', JSON.stringify(merged));
            } catch {}
          }
        }
      } catch (e) {}

      // 2. Fetch server orders strictly for the authenticated customer
      let backendOrders = [];
      try {
        const queryParams = new URLSearchParams();
        if (userEmail) queryParams.append('email', userEmail);
        if (userId) queryParams.append('userId', userId);
        if (userFullName) queryParams.append('customer', userFullName);

        const res = await fetch(`/api/payments/my-orders?${queryParams.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          gotUnauthorized = true;
        } else if (res.ok) {
          const data = await res.json();
          backendOrders = Array.isArray(data.data) ? data.data : [];
        }
      } catch (e) {}

      const userOrders = backendOrders.filter(ord => {
        const orderEmail = (ord.email || '').toLowerCase().trim();
        if (userId && ord.userId && ord.userId === userId) return true;
        if (userEmail && orderEmail && orderEmail === userEmail) return true;
        return false;
      });

      // Filter out dismissed notifications (merging local + cloud)
      const dismissedIds = new Set([...cloudDismissed, ...parseStoredArray('penny_dismissed_notifications')]);
      const activeOrders = userOrders.filter(ord => !dismissedIds.has(ord.id));

      // 4. Fetch customer care inquiries
      let userInquiries = [];
      try {
        const inqRes = await fetch(`/api/contact/my-inquiries?email=${encodeURIComponent(user.email)}&userId=${encodeURIComponent(user.id || '')}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (inqRes.status === 401) {
          gotUnauthorized = true;
        } else if (inqRes.ok) {
          const inqData = await inqRes.json();
          userInquiries = Array.isArray(inqData.data) ? inqData.data : [];
        }
      } catch (e) {}

      setSessionExpired(gotUnauthorized);

      const repliedInquiries = userInquiries.filter(i => (i.reply || i.status === 'replied') && !dismissedIds.has(i.id));

      // Build active notifications list
      const items = [];

      for (const ord of activeOrders) {
        const isBankTransfer = ord.paymentMethod === 'bank_transfer';
        const isPaymentConfirmed = ord.paymentConfirmed || !isBankTransfer;
        const status = ord.status || (isPaymentConfirmed ? 'Processing' : 'Awaiting Payment');
        const versionKey = `order_${ord.id}_${status}_${isPaymentConfirmed ? 'paid' : 'unpaid'}`;

        items.push({
          id: ord.id,
          type: 'order',
          title: `Order #${ord.id}`,
          status,
          date: ord.createdAt || new Date().toISOString(),
          versionKey,
          data: ord
        });
      }

      for (const inq of repliedInquiries) {
        const versionKey = `inquiry_${inq.id}_${inq.repliedAt || inq.reply}`;
        items.push({
          id: inq.id,
          type: 'inquiry',
          title: `Customer Care Response #${inq.id}`,
          status: 'Replied',
          date: inq.repliedAt || inq.createdAt || new Date().toISOString(),
          versionKey,
          data: inq
        });
      }

      // Sort newest first
      items.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
      setNotifications(items);

      // Check against seen notification keys (merging local + cloud)
      const seenKeys = new Set([...cloudSeen, ...parseStoredArray('penny_seen_notifications')]);
      const unreadItems = items.filter(item => !seenKeys.has(item.versionKey));

      // If user is actively viewing the notifications tab, mark them seen immediately to prevent persistent badge
      const isViewingNotifications = typeof window !== 'undefined' && 
        window.location.pathname === '/account' && 
        (new URLSearchParams(window.location.search).get('tab') === 'notifications' || sessionStorage.getItem('penny_account_tab') === 'notifications');

      if (isViewingNotifications && unreadItems.length > 0) {
        const existing = parseStoredArray('penny_seen_notifications');
        const updated = Array.from(new Set([...existing, ...items.map(n => n.versionKey)]));
        try {
          localStorage.setItem('penny_seen_notifications', JSON.stringify(updated));
          const repliedInqIds = repliedInquiries.map(i => i.id);
          if (repliedInqIds.length > 0) {
            const seenInqs = parseStoredArray('penny_seen_inquiries');
            localStorage.setItem('penny_seen_inquiries', JSON.stringify(Array.from(new Set([...seenInqs, ...repliedInqIds]))));
            window.dispatchEvent(new Event('penny_inquiries_seen'));
          }
        } catch {}
        setUnreadCount(0);
        setHasUnreadNotifications(false);
        fetch('/api/auth/notifications-state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ email: user.email, userId: user.id, seenNotifications: updated }),
        }).catch(() => {});
      } else {
        setUnreadCount(unreadItems.length);
        setHasUnreadNotifications(unreadItems.length > 0);
      }
    } catch (err) {
      console.warn('Error fetching notifications:', err);
    }
  }, [user]);

  // Mark specific notification versionKeys as seen without clearing unrelated notifications
  const markSpecificAsSeen = useCallback((versionKeys = []) => {
    if (!Array.isArray(versionKeys) || versionKeys.length === 0) return;

    try {
      const existing = parseStoredArray('penny_seen_notifications');
      const updated = Array.from(new Set([...existing, ...versionKeys]));
      localStorage.setItem('penny_seen_notifications', JSON.stringify(updated));

      const seenSet = new Set(updated);
      const remainingUnread = notifications.filter(item => !seenSet.has(item.versionKey));
      setUnreadCount(remainingUnread.length);
      setHasUnreadNotifications(remainingUnread.length > 0);

      if (user) {
        const token = localStorage.getItem('penny_customer_token');
        if (token) {
          fetch('/api/auth/notifications-state', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              email: user.email,
              userId: user.id,
              seenNotifications: updated,
            }),
          }).catch(() => {});
        }
      }
    } catch (e) {}
  }, [notifications, user]);

  // Mark all active notifications as seen with cross-device cloud sync
  const markAllAsSeen = useCallback((targetNotifications) => {
    const listToMark = Array.isArray(targetNotifications) && targetNotifications.length > 0 
      ? targetNotifications 
      : notifications;

    setHasUnreadNotifications(false);
    setUnreadCount(0);

    if (listToMark.length === 0) return;

    try {
      const existing = parseStoredArray('penny_seen_notifications');
      const updated = Array.from(new Set([...existing, ...listToMark.map(n => n.versionKey)]));
      localStorage.setItem('penny_seen_notifications', JSON.stringify(updated));

      const inquiryIds = listToMark.filter(n => n.type === 'inquiry').map(n => n.id);
      if (inquiryIds.length > 0) {
        const seenInqs = parseStoredArray('penny_seen_inquiries');
        localStorage.setItem('penny_seen_inquiries', JSON.stringify(Array.from(new Set([...seenInqs, ...inquiryIds]))));
        window.dispatchEvent(new Event('penny_inquiries_seen'));
      }

      if (user) {
        const token = localStorage.getItem('penny_customer_token');
        if (token) {
          fetch('/api/auth/notifications-state', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              email: user.email,
              userId: user.id,
              seenNotifications: updated,
            }),
          }).catch(() => {});
        }
      }
    } catch (e) {}
  }, [notifications, user]);

  // Sync on mount, user change, or update event
  useEffect(() => {
    fetchNotifications();

    const interval = setInterval(fetchNotifications, 12000);
    const handleUpdate = () => fetchNotifications();

    window.addEventListener('penny_notifications_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      clearInterval(interval);
      window.removeEventListener('penny_notifications_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [fetchNotifications]);

  return (
    <NotificationContext.Provider value={{
      notifications,
      unreadCount,
      hasUnreadNotifications,
      sessionExpired,
      markAllAsSeen,
      markSpecificAsSeen,
      refreshNotifications: fetchNotifications
    }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    return {
      notifications: [],
      unreadCount: 0,
      hasUnreadNotifications: false,
      sessionExpired: false,
      markAllAsSeen: () => {},
      markSpecificAsSeen: () => {},
      refreshNotifications: () => {}
    };
  }
  return context;
}

