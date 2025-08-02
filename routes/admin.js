const express = require('express');
const adminController = require('../controller/admin');
const router = express.Router();
const authMiddleware = require('../middleware/jwtauth');  

router.post('/getinfo', authMiddleware, adminController.getinfo);
router.post('/api/process-payment',  adminController.processPayment);
router.post('/approve-payment', authMiddleware, adminController.approvePayment);
router.post('/reject-payment', authMiddleware, adminController.rejectPayment);
router.post('/2fa/secret', authMiddleware,adminController.secret);  
router.post('/2fa/verify', adminController.verify);
router.post('/change-name', authMiddleware, adminController.changeUserName);
router.post('/change-email', authMiddleware, adminController.changeEmail);
router.post('/change-phone', authMiddleware,adminController.changePhoneNumber);
router.post('/charge-account',authMiddleware,adminController.chargeAnotherAccount);
module.exports = router;
