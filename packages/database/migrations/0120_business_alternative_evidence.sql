ALTER TABLE web_verification_documents DROP CONSTRAINT web_verification_documents_document_type_check;
ALTER TABLE web_verification_documents ADD CONSTRAINT web_verification_documents_document_type_check
 CHECK(document_type IN ('business_document','business_registration','business_nin','business_passport','business_drivers_license','business_photo','business_video'));
