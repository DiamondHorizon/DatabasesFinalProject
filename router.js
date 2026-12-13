import express from 'express';
import * as controller from './controller.js';

const router = express.Router();

// Partner's routes
router.get('/', controller.getCategories);
router.get('/shop', controller.getProductsByCategory);

// Items in cart
router.get('/cart', controller.getCart);

// Cart modifications
router.post('/cart/update', controller.postUpdateCart);
router.post('/cart/remove', controller.postRemoveFromCart);

// Add to cart
router.post('/cart/add', controller.postAddToCart);

// Customer registration
router.get('/register', controller.getRegister);
router.post('/register', controller.postRegister);

// Checkout
router.post('/checkout', controller.postCheckout);

// Get orders
router.get('/orders', controller.getOrders);

// Employee login and required password reset
function requireEmployee(req, res, next) {
  if (!req.session?.user || req.session.user.role !== 'employee') {
    return res.redirect('/emp_login');
  }
  if (req.session.user.mustResetPassword && req.path !== '/emp_reset_password') {
    return res.redirect('/emp_reset_password');
  }
  next();
}

router.get('/emp_login', controller.getEmployeeLogin);
router.post('/emp_login', controller.postEmployeeLogin);
router.get('/emp_reset_password', requireEmployee, controller.getEmployeeResetPassword);
router.post('/emp_reset_password', requireEmployee, controller.postEmployeeResetPassword);

// Employee products page
router.get('/emp_main', requireEmployee, controller.getEmployeeMain);
router.post('/emp_main/price', requireEmployee, controller.postEmployeePrice);
router.post('/emp_main/stock', requireEmployee, controller.postEmployeeStock);

// database connection example
router.get('/dbtest', controller.getDatabaseTest);

// Customer login & logout
router.get('/login', controller.getLogin);
router.post('/login', controller.postLogin);
router.post('/logout', controller.postLogout);

// Template example
router.get('/params/:id', controller.getParameter);

export default router;
