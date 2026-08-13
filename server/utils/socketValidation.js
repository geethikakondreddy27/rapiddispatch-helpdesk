const Joi = require('joi');

const ticketPayloadSchema = Joi.object({
  ticketId: Joi.string()
    .trim()
    .min(1)
    .max(100)
    .required()
});

const validateTicketPayload = (payload) => {
  return ticketPayloadSchema.validate(payload, {
    abortEarly: false,
    stripUnknown: true
  });
};

module.exports = {
  validateTicketPayload
};