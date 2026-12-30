package handlers

import (
 "github.com/gofiber/fiber/v2"
 "lume_api/internal/utils"
)

func (h *Handler) PendingRequests(c *fiber.Ctx) error {
 ctx,cancel:=h.withTimeout(c)
 defer cancel()
 rows,err:=h.DB.Query(ctx,`SELECT u.id::text,u.username FROM lume_follow_requests r JOIN users u ON u.id=r.requester_id WHERE r.recipient_id=$1 ORDER BY r.created_at DESC`,c.Locals("userId").(string))
 if err!=nil{return requestFailure(c)}
 defer rows.Close()
 list:=[]map[string]string{}
 for rows.Next(){
  var id,name string
  if err:=rows.Scan(&id,&name);err!=nil{return requestFailure(c)}
  list=append(list,map[string]string{"id":id,"username":name})
 }
 if rows.Err()!=nil{return requestFailure(c)}
 return utils.Success(c,200,list,"Solicitações")
}

func requestFailure(c *fiber.Ctx) error {
 return utils.Fail(c,503,"requestsUnavailable","Não foi possível atualizar as solicitações.","")
}

func (h *Handler) DecideRequest(c *fiber.Ctx) error {
 ctx,cancel:=h.withTimeout(c)
 defer cancel()
 // Only a pending row owned by this recipient can produce a follow.
 var removed bool
 err:=h.DB.QueryRow(ctx,`WITH pending AS (
 DELETE FROM lume_follow_requests WHERE recipient_id=$1 AND requester_id::text=$2 RETURNING requester_id,recipient_id
 ), accepted AS (
 INSERT INTO social(follower_id,following_id) SELECT requester_id,recipient_id FROM pending WHERE $3::boolean ON CONFLICT DO NOTHING
 ) SELECT EXISTS(SELECT 1 FROM pending)`,c.Locals("userId").(string),c.Params("id"),c.Method()=="POST").Scan(&removed)
 if err!=nil{return requestFailure(c)}
 if !removed{return utils.Fail(c,404,"notPending","Solicitação não encontrada.","")}
 return utils.Success(c,200,true,"Solicitação atualizada")
}

func (h *Handler) CancelRequest(c *fiber.Ctx) error {
 ctx,cancel:=h.withTimeout(c)
 defer cancel()
 _,err:=h.DB.Exec(ctx,`DELETE FROM lume_follow_requests WHERE requester_id=$1 AND recipient_id::text=$2`,c.Locals("userId").(string),c.Params("id"))
 if err!=nil{return requestFailure(c)}
 return utils.Success(c,200,map[string]bool{"pending":false},"Solicitação cancelada")
}
