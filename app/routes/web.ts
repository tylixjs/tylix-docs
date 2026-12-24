import { validated, type Router } from '@tylix/core'
import { ForumController } from '../controllers/ForumController.js'
import { moderationSchema, nameSchema, replySchema, solutionSchema, topicSchema } from '../validators/ForumValidator.js'

// Public routes: no login needed.
export async function publicRoutes(router: Router) {
  const forum = new ForumController()

  router.get('/api/forum/topics', (req, res) => forum.index(req, res))
  router.get('/api/forum/topics/:id', (req, res) => forum.show(req, res))
}

// Protected routes: every route here requires a logged-in user.
export async function protectedRoutes(router: Router) {
  const forum = new ForumController()

  router.post('/api/forum/topics', validated(topicSchema), (req, res) => forum.store(req, res))
  router.put('/api/forum/topics/:id', validated(topicSchema), (req, res) => forum.update(req, res))
  router.delete('/api/forum/topics/:id', (req, res) => forum.destroy(req, res))
  router.post('/api/forum/topics/:id/replies', validated(replySchema), (req, res) => forum.reply(req, res))
  router.post('/api/forum/topics/:id/solution', validated(solutionSchema), (req, res) => forum.solution(req, res))
  router.post('/api/forum/topics/:id/moderate', validated(moderationSchema), (req, res) => forum.moderate(req, res))
  router.put('/api/forum/replies/:id', validated(replySchema), (req, res) => forum.updateReply(req, res))
  router.delete('/api/forum/replies/:id', (req, res) => forum.destroyReply(req, res))
  router.post('/api/forum/preview', validated(replySchema), (req, res) => forum.preview(req, res))
  router.put('/api/forum/me', validated(nameSchema), (req, res) => forum.rename(req, res))
}

// For routes that guard themselves.
export async function routes(router: Router, { auth }: { auth: Parameters<ForumController['viewer']>[0] }) {
  router.get('/api/auth/viewer', new ForumController().viewer(auth))
}
