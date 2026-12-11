import express from 'express';
import * as controller from './controller.js';

const router = express.Router();

// cust_main Category Dropdown
router.get('/', controller.getCategories);
router.get('/products', controller.getProductsByCategory);

// Items in cart count
router.get('/cart', controller.getCart);
router.post('/cart/update', controller.postUpdateCart);
router.post('/cart/remove', controller.postRemoveFromCart);

// Add to cart
router.post('/cart/add', controller.postAddToCart);

// database connection example
router.get('/dbtest', controller.getDatabaseTest);

// login and session use
router.get('/login', controller.getLogin);
router.post('/login', controller.postLogin);
router.get('/logout', controller.getLogoutConfirm);
router.post('/logout', controller.postLogout);

// url parameter example
router.get('/params/:id', controller.getParameter);

export default router;
