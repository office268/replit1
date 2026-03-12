import { Router, type IRouter } from "express";
import conversationsRouter from "./conversations";
import messagesRouter from "./messages";

const router: IRouter = Router();

router.use(conversationsRouter);
router.use(messagesRouter);

export default router;
