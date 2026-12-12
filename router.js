import express from 'express';
import * as controller from './controller.js';

const router = express.Router();

// Partner's routes
router.get('/', controller.getCategories);
router.get('/products', controller.getProductsByCategory);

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
router.get('/orders', controller.getOrders);

// Get orders
router.get('/orders', controller.getOrders);

// database connection example
router.get('/dbtest', controller.getDatabaseTest);

// Customer login & logout
router.get('/login', controller.getLogin);
router.post('/login', controller.postLogin);
router.post('/logout', controller.postLogout);

// Template examples
router.get('/dbtest', controller.getDatabaseTest);
router.get('/params/:id', controller.getParameter);

export default router;
