import { Router } from "express";
import * as authController from "../controllers/auth.controller.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.post("/google", authController.googleSignup);
router.post("/register", authController.register);
router.post("/register/resend-otp", authController.resendRegistrationOtp);
router.post("/register/verify-otp", authController.verifyRegistrationOtp);
router.post("/login", authController.login);
router.post("/refresh", authController.refresh);
router.get("/check-username", authController.checkUsername);
router.get("/me", requireAuth, authController.me);
router.post("/otp/request", requireAuth, authController.requestOtp);
router.post("/otp/confirm", requireAuth, authController.confirmOtp);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);
router.post("/apple", authController.appleSignup);

export default router;
