import express from 'express';
import * as controller from './controller.js';

const router = express.Router();

// cust_main Category Dropdown
router.get('/', controller.getCategories);
router.get('/products', controller.getProductsByCategory);

// Add to cart
router.post('/cart/add', controller.postAddToCart);

// database connection example
router.get('/dbtest', controller.getDatabaseTest);

// login and session use examples
router.get('/login', (req, res) => {
	res.render('login', { title: 'Login' });
});
router.post('/login', controller.postLogin);
router.post('/logout', controller.postLogout);

// url parameter example
router.get('/params/:id', controller.getParameter);

export default router;
