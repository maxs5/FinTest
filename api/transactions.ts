import { database } from "../server/database.ts"
import { makeHandler } from "../server/http.ts"

export default makeHandler("transactions", database)
