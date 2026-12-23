import { useState } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import Home from './pages/Home';
import Shop from './pages/Shop';
import Checkout from './pages/Checkout';
import SignIn from './pages/SignIn';
import CreateAccount from './pages/CreateAccount';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Account from './pages/Account';
import Wishlist from './pages/Wishlist';
import About from './pages/About';
import Contact from './pages/Contact';
import CareGuide from './pages/CareGuide';
import Shipping from './pages/Shipping';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import AdminDashboard from './pages/AdminDashboard';
import AdminLogin from './pages/AdminLogin';
import AdminProtectedRoute from './components/admin/AdminProtectedRoute';
import { ModalProvider } from './context/ModalContext';
import { DialogProvider } from './context/DialogContext';
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import { WishlistProvider } from './context/WishlistContext';
import { ProductProvider } from './context/ProductContext';
import { NotificationProvider } from './context/NotificationContext';
import CartDrawer from './components/cart/CartDrawer';
import ScrollToTop from './components/common/ScrollToTop';
import SignatureIntro from './components/common/SignatureIntro';

function App() {
  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname === '/';
  });

  return (
    <AuthProvider>
      <NotificationProvider>
        <ProductProvider>
          <WishlistProvider>
            <CartProvider>
              {showIntro && <SignatureIntro onComplete={() => setShowIntro(false)} />}
              <Router>
                <ScrollToTop />
                <ModalProvider>
                  <DialogProvider>
                    <CartDrawer />
                    <Layout>
                      <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/shop" element={<Shop />} />
                        <Route path="/checkout" element={<Checkout />} />
                        
                        {/* Account & Auth Routes */}
                        <Route path="/account/login" element={<SignIn />} />
                        <Route path="/account/register" element={<CreateAccount />} />
                        <Route path="/account/forgot-password" element={<ForgotPassword />} />
                        <Route path="/account/reset-password" element={<ResetPassword />} />
                        <Route path="/reset-password" element={<ResetPassword />} />
                        <Route path="/account" element={<Account />} />
                        <Route path="/signin" element={<SignIn />} />
                        <Route path="/login" element={<SignIn />} />
                        <Route path="/create-account" element={<CreateAccount />} />
                        <Route path="/register" element={<CreateAccount />} />
                        <Route path="/forgot-password" element={<ForgotPassword />} />
                        
                        {/* Wishlist Route */}
                        <Route path="/wishlist" element={<Wishlist />} />

                        {/* Informational / Supporting Pages */}
                        <Route path="/about" element={<About />} />
                        <Route path="/contact" element={<Contact />} />
                        <Route path="/care-guide" element={<CareGuide />} />
                        <Route path="/care" element={<CareGuide />} />
                        <Route path="/shipping" element={<Shipping />} />
                        <Route path="/privacy" element={<Privacy />} />
                        <Route path="/terms" element={<Terms />} />
                        <Route path="/orders" element={<Account />} />
                        <Route path="/account/orders" element={<Account />} />

                        {/* Admin Management Dashboard & Security Gate */}
                        <Route path="/admin/login" element={<AdminLogin />} />
                        <Route 
                          path="/admin" 
                          element={
                            <AdminProtectedRoute>
                              <AdminDashboard />
                            </AdminProtectedRoute>
                          } 
                        />

                        {/* Temporary catch-all to prevent 404s while clicking header links */}
                        <Route path="*" element={<Home />} />
                      </Routes>
                    </Layout>
                  </DialogProvider>
                </ModalProvider>
              </Router>
            </CartProvider>
      </WishlistProvider>
    </ProductProvider>
  </NotificationProvider>
</AuthProvider>
  );
}

export default App;
