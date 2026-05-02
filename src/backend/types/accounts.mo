import Storage "mo:caffeineai-object-storage/Storage";

module {
  public type DormantAccount = {
    accountNumber : Text;
    accountName : Text;
    branch : Text;
    dateOfDormancy : Text;
  };

  public type PublicationAccount = {
    accountName : Text;
    branch : Text;
    dateOfDormancy : Text;
  };

  public type VerifyResult = {
    found : Bool;
    accountNumber : ?Text;
    accountName : ?Text;
    message : Text;
  };

  public type RecordAudit = {
    referenceId : Text;
    createdBy : ?Text;
    updatedAt : Text;
    updatedBy : ?Text;
    editedCount : Nat;
    source : Text;
  };

  public type AuditActorType = {
    #customer;
    #staff;
    #masterAdmin;
    #system;
  };

  public type AuditEntry = {
    id : Nat;
    createdAt : Text;
    actorType : AuditActorType;
    actorName : Text;
    area : Text;
    action : Text;
    summary : Text;
    accountNumber : ?Text;
    accountName : ?Text;
    referenceId : ?Text;
    details : [(Text, Text)];
  };

  public type ArchiveInfo = {
    isArchived : Bool;
    archivedAt : ?Text;
    archivedBy : ?Text;
    archiveReason : ?Text;
  };

  public type FollowupRecord = {
    id : Nat;
    accountNumber : Text;
    accountName : Text;
    phoneNumber : Text;
    createdAt : Text;
    audit : RecordAudit;
    archive : ArchiveInfo;
  };

  public type OnlineReactivation = {
    id : Nat;
    fullName : Text;
    phoneNumber : Text;
    accountNumber : Text;
    extraInfo : ?Text;
    ghanaCardFrontKey : Storage.ExternalBlob;
    ghanaCardBackKey : Storage.ExternalBlob;
    ghanaCardSelfieKey : Storage.ExternalBlob;
    createdAt : Text;
    status : Text;
    activatedAt : ?Text;
    audit : RecordAudit;
    archive : ArchiveInfo;
  };

  public type AlreadyActivated = {
    id : Nat;
    fullName : Text;
    phoneNumber : Text;
    accountNumber : Text;
    extraInfo : ?Text;
    ghanaCardFrontKey : Storage.ExternalBlob;
    ghanaCardBackKey : Storage.ExternalBlob;
    ghanaCardSelfieKey : Storage.ExternalBlob;
    createdAt : Text;
    exportedAt : Text;
    originReactivationId : Nat;
    audit : RecordAudit;
    archive : ArchiveInfo;
  };

  public type StaffPermissions = {
    followups : Bool;
    reactivations : Bool;
    activated : Bool;
    accessControl : Bool;
  };

  public type StaffUser = {
    id : Text;
    username : Text;
    isMasterAdmin : Bool;
    permissions : StaffPermissions;
    mustChangePassword : Bool;
    createdAt : Text;
    updatedAt : Text;
    active : Bool;
  };

  public type StoredStaffUser = {
    id : Text;
    username : Text;
    passwordHash : Text;
    isMasterAdmin : Bool;
    permissions : StaffPermissions;
    mustChangePassword : Bool;
    createdAt : Text;
    updatedAt : Text;
    active : Bool;
  };

  public type StaffSession = {
    token : Text;
    userId : Text;
    username : Text;
    isMasterAdmin : Bool;
    permissions : StaffPermissions;
    mustChangePassword : Bool;
    createdAt : Text;
    lastSeenAt : Text;
  };

  public type SubmissionAck = {
    message : Text;
    referenceId : Text;
    edited : Bool;
  };

  public type FollowupSubmission = {
    accountNumber : Text;
    phoneNumber : Text;
    accountName : ?Text;
    source : Text;
    createdBy : ?Text;
  };

  public type ReactivationSubmission = {
    fullName : Text;
    phoneNumber : Text;
    accountNumber : Text;
    extraInfo : ?Text;
    ghanaCardFrontKey : Storage.ExternalBlob;
    ghanaCardBackKey : Storage.ExternalBlob;
    ghanaCardSelfieKey : Storage.ExternalBlob;
    ghanaCardFrontMimeType : Text;
    ghanaCardBackMimeType : Text;
    ghanaCardSelfieMimeType : Text;
    ghanaCardFrontSizeBytes : Nat;
    ghanaCardBackSizeBytes : Nat;
    ghanaCardSelfieSizeBytes : Nat;
    ghanaCardFrontWidth : Nat;
    ghanaCardFrontHeight : Nat;
    ghanaCardBackWidth : Nat;
    ghanaCardBackHeight : Nat;
    ghanaCardSelfieWidth : Nat;
    ghanaCardSelfieHeight : Nat;
    source : Text;
    createdBy : ?Text;
  };

  public type StaffAuthResponse = {
    token : Text;
    user : StaffUser;
  };
};
