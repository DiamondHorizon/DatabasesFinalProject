import express from 'express';
import * as controller from './controller.js';

const router = express.Router();

// Partner's routes (untouched)
router.get('/', controller.getCategories);
router.get('/products', controller.getProductsByCategory);
router.post('/cart/add', controller.postAddToCart);

// Customer registration
router.get('/register', controller.getRegister);
router.post('/register', controller.postRegister);

// Customer login & logout
router.get('/login', controller.getLogin);
router.post('/login', controller.postLogin);
router.post('/logout', controller.postLogout);

// Template examples
router.get('/dbtest', controller.getDatabaseTest);
router.get('/params/:id', controller.getParameter);

export default router;
