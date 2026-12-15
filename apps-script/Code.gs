/**
 * PARI COLLECTION — GOOGLE APPS SCRIPT BACKEND (FREE GOOGLE SHEETS DATABASE)
 * Location: Khairabad, Sitapur, Uttar Pradesh, India
 *
 * SETUP:
 * 1. Create a Google Spreadsheet and open Extensions -> Apps Script.
 * 2. Paste this entire file into Code.gs.
 * 3. Run setupDatabase() once to initialize all 7 sheets with headers & default campaigns.
 * 4. In Project Settings -> Script Properties, set:
 *      - GAS_SHARED_SECRET = <strong-random-32-char-secret>
 * 5. Deploy -> New deployment -> Web app:
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 6. Copy the Web App URL into Netlify / AI Studio environment variables as GAS_WEB_APP_URL
 *    and GAS_SHARED_SECRET. Never expose GAS_SHARED_SECRET in frontend JavaScript.
 */

var SHEET_SCHEMAS = {
  Customers: [
    'CustomerID', 'Name', 'Phone', 'City', 'Birthday', 'Gender',
    'RegistrationDate', 'RegistrationConsent', 'MarketingConsent',
    'MarketingConsentDate', 'OptOutDate', 'Status'
  ],
  Purchases: [
    'TransactionID', 'CustomerID', 'InvoiceNumber', 'PurchaseDate',
    'SaleAmount', 'Category', 'Notes', 'RedeemedCouponCode', 'CreatedAt'
  ],
  Coupons: [
    'CouponCode', 'CustomerID', 'CampaignID', 'CampaignName',
    'Reward', 'MinimumAmount', 'ExpiryDate', 'Status',
    'Scratched', 'ScratchedAt', 'CreatedAt', 'RedeemedAt', 'RedeemedInvoice'
  ],
  Campaigns: [
    'CampaignID', 'CampaignName', 'Description', 'StartDate',
    'EndDate', 'TargetSegment', 'MessageTemplate', 'RewardsJSON', 'Status'
  ],
  MessageLogs: [
    'LogID', 'CustomerID', 'CampaignID', 'MessageType',
    'CreatedAt', 'DeliveryMethod', 'Status'
  ],
  Settings: ['Key', 'Value'],
  AuditLogs: ['AuditID', 'Timestamp', 'Actor', 'Action', 'Details']
};

function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(SHEET_SCHEMAS[name]);
      sheet.getRange(1, 1, 1, SHEET_SCHEMAS[name].length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });

  // Seed default shop settings if empty
  var settingsSheet = ss.getSheetByName('Settings');
  if (settingsSheet.getLastRow() <= 1) {
    settingsSheet.appendRow(['shopName', 'PARI COLLECTION']);
    settingsSheet.appendRow(['location', 'Khairabad, Sitapur, Uttar Pradesh']);
    settingsSheet.appendRow(['whatsappNumber', '']);
    settingsSheet.appendRow(['defaultCampaignId', 'CAMP-001']);
    settingsSheet.appendRow(['publicBaseUrl', '']);
  }

  // Seed default welcome campaign if empty
  var campSheet = ss.getSheetByName('Campaigns');
  if (campSheet.getLastRow() <= 1) {
    var today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
    var end = Utilities.formatDate(
      new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      'Asia/Kolkata',
      'yyyy-MM-dd'
    );
    var rewards = JSON.stringify([
      { label: '₹50 OFF on shopping ₹499+', minimumAmount: 499, weight: 40 },
      { label: '₹100 OFF on shopping ₹999+', minimumAmount: 999, weight: 30 },
      { label: '₹150 OFF on shopping ₹1499+', minimumAmount: 1499, weight: 15 },
      { label: 'Special Boutique Gift', minimumAmount: 799, weight: 10 },
      { label: 'Next Visit ₹75 Bonus Coupon', minimumAmount: 699, weight: 5 }
    ]);
    campSheet.appendRow([
      'CAMP-001',
      'Pari Festive Welcome Scratch',
      'Instant digital scratch card issued once to new Pari Collection Customer Club members.',
      today,
      end,
      'All Opted-In',
      'Namaste {name}! Welcome to Pari Collection, Khairabad (ID: {customerId}). Your Shopping Reward {couponCode} is ready! Scratch here: {scratchLink} (Valid till {expiry}).',
      rewards,
      'Active'
    ]);
  }
}

function checkSecretStatus() {
  var val = String(
    PropertiesService.getScriptProperties().getProperty('GAS_SHARED_SECRET') || ''
  ).trim();
  if (!val) {
    Logger.log('GAS_SHARED_SECRET is MISSING in Script Properties. Add it and click Save script properties.');
  } else {
    Logger.log('GAS_SHARED_SECRET is SAVED (length: ' + val.length + ' characters).');
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expectedSecret = String(
      PropertiesService.getScriptProperties().getProperty('GAS_SHARED_SECRET') || ''
    ).trim();
    var receivedSecret = String(body.secret || '').trim();
    if (!expectedSecret) {
      return jsonOut({
        ok: false,
        error: 'GAS_SHARED_SECRET is not set in Apps Script Project Settings -> Script Properties.'
      });
    }
    if (receivedSecret !== expectedSecret) {
      return jsonOut({
        ok: false,
        error:
          'Unauthorized: GAS_SHARED_SECRET mismatch (sent length: ' +
          receivedSecret.length +
          ', Apps Script length: ' +
          expectedSecret.length +
          ').'
      });
    }

    var action = body.action;
    var payload = body.payload || {};

    switch (action) {
      case 'publicConfig':
        return jsonOut({ ok: true, data: handlePublicConfig() });
      case 'registerCustomer':
        return jsonOut({ ok: true, data: handleRegisterCustomer(payload) });
      case 'getCoupon':
        return jsonOut({ ok: true, data: handleGetCoupon(payload.couponCode) });
      case 'revealCoupon':
        return jsonOut({ ok: true, data: handleRevealCoupon(payload.couponCode) });
      case 'adminOverview':
        return jsonOut({ ok: true, data: handleAdminOverview() });
      case 'recordPurchase':
        return jsonOut({ ok: true, data: handleRecordPurchase(payload) });
      case 'redeemCoupon':
        return jsonOut({ ok: true, data: handleRedeemCoupon(payload) });
      case 'saveCampaign':
        return jsonOut({ ok: true, data: handleSaveCampaign(payload) });
      case 'issueCampaignCoupon':
        return jsonOut({ ok: true, data: handleIssueCampaignCoupon(payload) });
      case 'updateConsent':
        return jsonOut({ ok: true, data: handleUpdateConsent(payload) });
      case 'logMessage':
        return jsonOut({ ok: true, data: handleLogMessage(payload) });
      case 'updateSettings':
        return jsonOut({ ok: true, data: handleUpdateSettings(payload) });
      default:
        return jsonOut({ ok: false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    return jsonOut({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function normalizePhone(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) return digits;
  if (digits.length === 11 && digits.charAt(0) === '0' && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.slice(0, 2) === '91' && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  throw new Error('Please enter a valid 10-digit Indian mobile number.');
}

function maskPhone(phone10) {
  return '••••••' + String(phone10).slice(-4);
}

function todayYmd() {
  return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
}

function sheetRows(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var row = {};
    for (var j = 0; j < headers.length; j++) {
      row[headers[j]] = values[i][j];
    }
    row._rowIndex = i + 1;
    out.push(row);
  }
  return out;
}

function getSettingsObj() {
  var rows = sheetRows('Settings');
  var obj = {
    shopName: 'PARI COLLECTION',
    location: 'Khairabad, Sitapur, Uttar Pradesh',
    whatsappNumber: '',
    defaultCampaignId: 'CAMP-001',
    publicBaseUrl: ''
  };
  rows.forEach(function (r) {
    if (r.Key) obj[r.Key] = String(r.Value || '');
  });
  return obj;
}

function appendAudit(actor, action, details) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('AuditLogs');
  var seq = Math.max(1, sheet.getLastRow());
  var id = 'AUD-' + ('000000' + seq).slice(-6);
  sheet.appendRow([id, new Date().toISOString(), actor, action, details]);
}

function pickWeightedReward(rewards) {
  if (!rewards || !rewards.length) {
    return { label: '₹50 OFF on shopping ₹499+', minimumAmount: 499, weight: 100 };
  }
  var total = rewards.reduce(function (s, r) { return s + Number(r.weight || 1); }, 0);
  var roll = Math.random() * total;
  for (var i = 0; i < rewards.length; i++) {
    roll -= Number(rewards[i].weight || 1);
    if (roll <= 0) return rewards[i];
  }
  return rewards[rewards.length - 1];
}

function generateCouponCode(existingSet) {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (var t = 0; t < 25; t++) {
    var code = 'PARI-';
    for (var i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    if (!existingSet[code]) return code;
  }
  throw new Error('Could not generate unique coupon code.');
}

function handlePublicConfig() {
  var settings = getSettingsObj();
  var campaigns = sheetRows('Campaigns');
  var active = campaigns.filter(function (c) { return c.Status === 'Active'; })[0];
  return {
    shopName: settings.shopName,
    location: settings.location,
    whatsappNumber: settings.whatsappNumber,
    activeCampaignName: active ? active.CampaignName : 'Pari Collection Rewards',
    publicBaseUrl: settings.publicBaseUrl
  };
}

function handleRegisterCustomer(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var name = String(payload.name || '').trim();
    if (name.length < 2) throw new Error('Customer name is required.');
    if (!payload.registrationConsent) throw new Error('Registration consent is required.');
    var phone = normalizePhone(payload.phone);
    var settings = getSettingsObj();
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var custSheet = ss.getSheetByName('Customers');
    var couponSheet = ss.getSheetByName('Coupons');
    var customers = sheetRows('Customers');
    var coupons = sheetRows('Coupons');
    var campaigns = sheetRows('Campaigns');
    var today = todayYmd();
    var nowIso = new Date().toISOString();

    var activeCampaign = campaigns.filter(function (c) {
      return c.CampaignID === settings.defaultCampaignId && c.Status === 'Active';
    })[0] || campaigns.filter(function (c) { return c.Status === 'Active'; })[0] || null;

    var existing = customers.filter(function (c) { return String(c.Phone) === phone; })[0];
    if (existing) {
      var existingCoupon = coupons.filter(function (cp) {
        return cp.CustomerID === existing.CustomerID && cp.Status === 'Active';
      })[0] || coupons.filter(function (cp) {
        return cp.CustomerID === existing.CustomerID;
      })[0] || null;

      return {
        duplicate: true,
        customerId: existing.CustomerID,
        name: existing.Name,
        maskedPhone: maskPhone(existing.Phone),
        registrationDate: existing.RegistrationDate,
        couponCode: existingCoupon ? existingCoupon.CouponCode : null,
        campaignName: existingCoupon ? existingCoupon.CampaignName : null,
        expiryDate: existingCoupon ? existingCoupon.ExpiryDate : null,
        shopWhatsappNumber: settings.whatsappNumber
      };
    }

    var seq = Math.max(1, custSheet.getLastRow());
    var customerId = 'PARI-' + ('000000' + seq).slice(-6);
    var marketing = Boolean(payload.marketingConsent);
    custSheet.appendRow([
      customerId,
      name,
      phone,
      String(payload.city || '').trim(),
      String(payload.birthday || '').trim(),
      String(payload.gender || '').trim(),
      nowIso,
      true,
      marketing,
      marketing ? nowIso : '',
      '',
      'Active'
    ]);

    var issuedCode = null;
    var issuedCampName = null;
    var issuedExpiry = null;

    if (activeCampaign) {
      var codeSet = {};
      coupons.forEach(function (cp) { codeSet[cp.CouponCode] = true; });
      var rewards = JSON.parse(activeCampaign.RewardsJSON || '[]');
      var tier = pickWeightedReward(rewards);
      issuedCode = generateCouponCode(codeSet);
      issuedCampName = activeCampaign.CampaignName;
      issuedExpiry = String(activeCampaign.EndDate || today);
      couponSheet.appendRow([
        issuedCode,
        customerId,
        activeCampaign.CampaignID,
        issuedCampName,
        tier.label,
        Number(tier.minimumAmount || 0),
        issuedExpiry,
        'Active',
        false,
        '',
        nowIso,
        '',
        ''
      ]);
    }

    appendAudit('Public QR', 'CUSTOMER_REGISTERED', 'Registered ' + customerId + ' (' + name + ')');

    return {
      duplicate: false,
      customerId: customerId,
      name: name,
      maskedPhone: maskPhone(phone),
      registrationDate: nowIso,
      couponCode: issuedCode,
      campaignName: issuedCampName,
      expiryDate: issuedExpiry,
      shopWhatsappNumber: settings.whatsappNumber
    };
  } finally {
    lock.releaseLock();
  }
}

function handleGetCoupon(couponCode) {
  var code = String(couponCode || '').trim().toUpperCase();
  var coupons = sheetRows('Coupons');
  var cp = coupons.filter(function (c) { return c.CouponCode === code; })[0];
  if (!cp) throw new Error('Scratch card coupon not found.');
  var customers = sheetRows('Customers');
  var cust = customers.filter(function (c) { return c.CustomerID === cp.CustomerID; })[0];
  var firstName = cust ? String(cust.Name).split(/\s+/)[0] : 'Valued Guest';
  var settings = getSettingsObj();
  var status = cp.Status === 'Redeemed' ? 'Redeemed' : (String(cp.ExpiryDate) < todayYmd() ? 'Expired' : 'Active');
  var scratched = cp.Scratched === true || cp.Scratched === 'TRUE' || status === 'Redeemed';

  return {
    couponCode: cp.CouponCode,
    customerId: cp.CustomerID,
    customerFirstName: firstName,
    campaignName: cp.CampaignName,
    reward: scratched ? cp.Reward : null,
    minimumAmount: Number(cp.MinimumAmount || 0),
    expiryDate: String(cp.ExpiryDate),
    status: status,
    scratched: scratched,
    redeemedAt: String(cp.RedeemedAt || ''),
    shopName: settings.shopName,
    location: settings.location,
    shopWhatsappNumber: settings.whatsappNumber
  };
}

function handleRevealCoupon(couponCode) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var code = String(couponCode || '').trim().toUpperCase();
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Coupons');
    var coupons = sheetRows('Coupons');
    var cp = coupons.filter(function (c) { return c.CouponCode === code; })[0];
    if (!cp) throw new Error('Coupon not found.');
    if (!(cp.Scratched === true || cp.Scratched === 'TRUE')) {
      sheet.getRange(cp._rowIndex, 9).setValue(true);
      sheet.getRange(cp._rowIndex, 10).setValue(new Date().toISOString());
      appendAudit('Customer Scratch', 'COUPON_REVEALED', 'Coupon ' + code + ' revealed.');
    }
    return handleGetCoupon(code);
  } finally {
    lock.releaseLock();
  }
}

function handleRecordPurchase(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var custRows = sheetRows('Customers');
    var purchSheet = ss.getSheetByName('Purchases');
    var purchRows = sheetRows('Purchases');
    var couponSheet = ss.getSheetByName('Coupons');
    var couponRows = sheetRows('Coupons');

    var customerId = String(payload.customerId || '').trim().toUpperCase();
    var cust = custRows.filter(function (c) { return c.CustomerID === customerId; })[0];
    if (!cust) throw new Error('Customer ' + customerId + ' not found.');

    var saleAmount = Number(payload.saleAmount);
    if (!saleAmount || saleAmount <= 0) throw new Error('Sale amount must be positive.');

    var invoice = String(payload.invoiceNumber || '').trim();
    if (invoice) {
      var dup = purchRows.filter(function (p) {
        return String(p.InvoiceNumber || '').toLowerCase() === invoice.toLowerCase();
      })[0];
      if (dup) throw new Error('Duplicate invoice number: ' + invoice);
    }

    var redeemCode = String(payload.redeemCouponCode || '').trim().toUpperCase();
    if (redeemCode) {
      var cp = couponRows.filter(function (c) { return c.CouponCode === redeemCode; })[0];
      if (!cp) throw new Error('Coupon not found.');
      if (cp.CustomerID !== customerId) throw new Error('Coupon belongs to a different customer.');
      if (cp.Status === 'Redeemed') throw new Error('Coupon already redeemed.');
      if (String(cp.ExpiryDate) < todayYmd()) throw new Error('Coupon expired.');
      if (saleAmount < Number(cp.MinimumAmount || 0)) {
        throw new Error('Minimum shopping ₹' + cp.MinimumAmount + ' required.');
      }
      couponSheet.getRange(cp._rowIndex, 8).setValue('Redeemed');
      couponSheet.getRange(cp._rowIndex, 12).setValue(new Date().toISOString());
      couponSheet.getRange(cp._rowIndex, 13).setValue(invoice);
    }

    var seq = Math.max(1, purchSheet.getLastRow());
    var txnId = 'TXN-' + ('000000' + seq).slice(-6);
    var pDate = String(payload.purchaseDate || todayYmd()).slice(0, 10);
    var nowIso = new Date().toISOString();

    purchSheet.appendRow([
      txnId,
      customerId,
      invoice,
      pDate,
      saleAmount,
      String(payload.category || 'Boutique Apparel'),
      String(payload.notes || ''),
      redeemCode,
      nowIso
    ]);

    appendAudit('Admin Staff', 'PURCHASE_RECORDED', txnId + ' for ' + customerId + ' ₹' + saleAmount);
    return { transactionId: txnId, customerId: customerId, saleAmount: saleAmount };
  } finally {
    lock.releaseLock();
  }
}

function handleRedeemCoupon(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var code = String(payload.couponCode || '').trim().toUpperCase();
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Coupons');
    var cp = sheetRows('Coupons').filter(function (c) { return c.CouponCode === code; })[0];
    if (!cp) throw new Error('Coupon not found.');
    if (cp.Status === 'Redeemed') throw new Error('Coupon already redeemed.');
    if (String(cp.ExpiryDate) < todayYmd()) throw new Error('Coupon expired.');
    if (payload.saleAmount !== undefined && Number(payload.saleAmount) < Number(cp.MinimumAmount || 0)) {
      throw new Error('Minimum shopping ₹' + cp.MinimumAmount + ' required.');
    }
    sheet.getRange(cp._rowIndex, 8).setValue('Redeemed');
    sheet.getRange(cp._rowIndex, 12).setValue(new Date().toISOString());
    if (payload.invoiceNumber) sheet.getRange(cp._rowIndex, 13).setValue(String(payload.invoiceNumber));
    appendAudit('Admin Staff', 'COUPON_REDEEMED', 'Redeemed ' + code);
    return { couponCode: code, status: 'Redeemed' };
  } finally {
    lock.releaseLock();
  }
}

function handleSaveCampaign(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Campaigns');
    var rows = sheetRows('Campaigns');
    var rewardsJson = JSON.stringify(payload.rewards || []);
    if (payload.campaignId) {
      var existing = rows.filter(function (c) { return c.CampaignID === payload.campaignId; })[0];
      if (existing) {
        sheet.getRange(existing._rowIndex, 2, 1, 8).setValues([[
          payload.campaignName,
          payload.description || '',
          payload.startDate,
          payload.endDate,
          payload.targetSegment,
          payload.messageTemplate,
          rewardsJson,
          payload.status || 'Active'
        ]]);
        appendAudit('Admin', 'CAMPAIGN_UPDATED', payload.campaignId);
        return payload;
      }
    }
    var seq = Math.max(1, sheet.getLastRow());
    var id = 'CAMP-' + ('000' + seq).slice(-3);
    sheet.appendRow([
      id,
      payload.campaignName,
      payload.description || '',
      payload.startDate || todayYmd(),
      payload.endDate || todayYmd(),
      payload.targetSegment || 'All Opted-In',
      payload.messageTemplate || '',
      rewardsJson,
      payload.status || 'Active'
    ]);
    appendAudit('Admin', 'CAMPAIGN_CREATED', id);
    return { campaignId: id };
  } finally {
    lock.releaseLock();
  }
}

function handleIssueCampaignCoupon(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Coupons');
    var coupons = sheetRows('Coupons');
    var camp = sheetRows('Campaigns').filter(function (c) { return c.CampaignID === payload.campaignId; })[0];
    if (!camp) throw new Error('Campaign not found.');
    var codeSet = {};
    coupons.forEach(function (c) { codeSet[c.CouponCode] = true; });
    var tier = pickWeightedReward(JSON.parse(camp.RewardsJSON || '[]'));
    var code = generateCouponCode(codeSet);
    sheet.appendRow([
      code,
      payload.customerId,
      camp.CampaignID,
      camp.CampaignName,
      tier.label,
      Number(tier.minimumAmount || 0),
      String(camp.EndDate),
      'Active',
      false,
      '',
      new Date().toISOString(),
      '',
      ''
    ]);
    appendAudit('Admin', 'CAMPAIGN_COUPON_ISSUED', code + ' -> ' + payload.customerId);
    return { couponCode: code, reward: tier.label, minimumAmount: tier.minimumAmount };
  } finally {
    lock.releaseLock();
  }
}

function handleUpdateConsent(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Customers');
    var cust = sheetRows('Customers').filter(function (c) { return c.CustomerID === payload.customerId; })[0];
    if (!cust) throw new Error('Customer not found.');
    var nowIso = new Date().toISOString();
    var consent = Boolean(payload.marketingConsent);
    sheet.getRange(cust._rowIndex, 9).setValue(consent);
    if (consent) {
      sheet.getRange(cust._rowIndex, 10).setValue(nowIso);
      sheet.getRange(cust._rowIndex, 11).setValue('');
      sheet.getRange(cust._rowIndex, 12).setValue('Active');
    } else {
      sheet.getRange(cust._rowIndex, 11).setValue(nowIso);
      sheet.getRange(cust._rowIndex, 12).setValue('OptedOut');
    }
    appendAudit('Admin', consent ? 'CUSTOMER_OPTED_IN' : 'CUSTOMER_OPTED_OUT', payload.customerId);
    return { customerId: payload.customerId, marketingConsent: consent };
  } finally {
    lock.releaseLock();
  }
}

function handleLogMessage(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var cust = sheetRows('Customers').filter(function (c) { return c.CustomerID === payload.customerId; })[0];
    if (!cust) throw new Error('Customer not found.');
    if (!(cust.MarketingConsent === true || cust.MarketingConsent === 'TRUE') || cust.Status === 'OptedOut') {
      throw new Error('Customer has not opted in to WhatsApp marketing.');
    }
    var sheet = ss.getSheetByName('MessageLogs');
    var seq = Math.max(1, sheet.getLastRow());
    var logId = 'MSG-' + ('000000' + seq).slice(-6);
    var nowIso = new Date().toISOString();
    sheet.appendRow([
      logId,
      payload.customerId,
      payload.campaignId || 'GENERAL',
      payload.messageType || 'Promotional',
      nowIso,
      'WhatsApp Click-to-Chat',
      'Opened'
    ]);
    return { logId: logId };
  } finally {
    lock.releaseLock();
  }
}

function handleUpdateSettings(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Settings');
    var rows = sheetRows('Settings');
    Object.keys(payload).forEach(function (k) {
      var found = rows.filter(function (r) { return r.Key === k; })[0];
      if (found) {
        sheet.getRange(found._rowIndex, 2).setValue(String(payload[k] || ''));
      } else {
        sheet.appendRow([k, String(payload[k] || '')]);
      }
    });
    appendAudit('Admin', 'SETTINGS_UPDATED', 'Updated settings');
    return getSettingsObj();
  } finally {
    lock.releaseLock();
  }
}

function handleAdminOverview() {
  var customersRaw = sheetRows('Customers');
  var purchasesRaw = sheetRows('Purchases');
  var couponsRaw = sheetRows('Coupons');
  var campaignsRaw = sheetRows('Campaigns');
  var logsRaw = sheetRows('MessageLogs');
  var auditRaw = sheetRows('AuditLogs');
  var settings = getSettingsObj();
  var today = todayYmd();

  var coupons = couponsRaw.map(function (c) {
    var st = c.Status === 'Redeemed' ? 'Redeemed' : (String(c.ExpiryDate) < today ? 'Expired' : 'Active');
    return {
      couponCode: c.CouponCode,
      customerId: c.CustomerID,
      campaignId: c.CampaignID,
      campaignName: c.CampaignName,
      reward: c.Reward,
      minimumAmount: Number(c.MinimumAmount || 0),
      expiryDate: String(c.ExpiryDate),
      status: st,
      scratched: c.Scratched === true || c.Scratched === 'TRUE' || st === 'Redeemed',
      scratchedAt: String(c.ScratchedAt || ''),
      createdAt: String(c.CreatedAt || ''),
      redeemedAt: String(c.RedeemedAt || ''),
      redeemedInvoice: String(c.RedeemedInvoice || '')
    };
  });

  var purchases = purchasesRaw.map(function (p) {
    return {
      transactionId: p.TransactionID,
      customerId: p.CustomerID,
      invoiceNumber: String(p.InvoiceNumber || ''),
      purchaseDate: String(p.PurchaseDate),
      saleAmount: Number(p.SaleAmount || 0),
      category: String(p.Category || ''),
      notes: String(p.Notes || ''),
      redeemedCouponCode: String(p.RedeemedCouponCode || ''),
      createdAt: String(p.CreatedAt || '')
    };
  });

  var customers = customersRaw.map(function (c) {
    var list = purchases.filter(function (p) { return p.customerId === c.CustomerID; });
    var totalAmt = list.reduce(function (s, p) { return s + p.saleAmount; }, 0);
    var lastDate = list.reduce(function (m, p) { return p.purchaseDate > m ? p.purchaseDate : m; }, '');
    var cat = totalAmt >= 5000 || list.length >= 4 ? 'VIP Customer' : (list.length >= 2 ? 'Regular Customer' : 'New Customer');
    return {
      customerId: c.CustomerID,
      name: c.Name,
      phone: String(c.Phone),
      city: String(c.City || ''),
      birthday: String(c.Birthday || ''),
      gender: String(c.Gender || ''),
      registrationDate: String(c.RegistrationDate),
      registrationConsent: true,
      marketingConsent: c.MarketingConsent === true || c.MarketingConsent === 'TRUE',
      marketingConsentDate: String(c.MarketingConsentDate || ''),
      optOutDate: String(c.OptOutDate || ''),
      status: c.Status === 'OptedOut' ? 'OptedOut' : 'Active',
      totalPurchases: list.length,
      totalPurchaseAmount: totalAmt,
      lastPurchaseDate: lastDate,
      category: cat,
      activeCoupons: coupons.filter(function (cp) { return cp.customerId === c.CustomerID && cp.status === 'Active'; }).length
    };
  });

  return {
    metrics: {
      totalCustomers: customers.length,
      newCustomers: customers.filter(function (c) { return c.category === 'New Customer'; }).length,
      totalSales: purchases.reduce(function (s, p) { return s + p.saleAmount; }, 0),
      totalTransactions: purchases.length,
      repeatCustomers: customers.filter(function (c) { return c.totalPurchases >= 2; }).length,
      marketingConsentCount: customers.filter(function (c) { return c.marketingConsent && c.status !== 'OptedOut'; }).length,
      activeCoupons: coupons.filter(function (cp) { return cp.status === 'Active'; }).length,
      redeemedCoupons: coupons.filter(function (cp) { return cp.status === 'Redeemed'; }).length,
      expiredCoupons: coupons.filter(function (cp) { return cp.status === 'Expired'; }).length
    },
    customers: customers,
    purchases: purchases,
    coupons: coupons,
    campaigns: campaignsRaw.map(function (c) {
      return {
        campaignId: c.CampaignID,
        campaignName: c.CampaignName,
        description: c.Description,
        startDate: String(c.StartDate),
        endDate: String(c.EndDate),
        targetSegment: c.TargetSegment,
        messageTemplate: c.MessageTemplate,
        rewards: JSON.parse(c.RewardsJSON || '[]'),
        status: c.Status
      };
    }),
    messageLogs: logsRaw.map(function (l) {
      return {
        logId: l.LogID,
        customerId: l.CustomerID,
        campaignId: l.CampaignID,
        messageType: l.MessageType,
        createdAt: String(l.CreatedAt),
        deliveryMethod: l.DeliveryMethod,
        status: l.Status
      };
    }),
    auditLogs: auditRaw.map(function (a) {
      return {
        auditId: a.AuditID,
        timestamp: String(a.Timestamp),
        actor: a.Actor,
        action: a.Action,
        details: a.Details
      };
    }).reverse(),
    settings: settings,
    gasBridge: { configured: true, lastSyncError: null }
  };
}
