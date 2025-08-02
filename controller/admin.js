const Card = require('../models/card');
const User = require('../models/user');
const Phone = require('../models/device');
const Account = require('../models/account');
const admin = require('firebase-admin');
const sequelize = require('../util/database');
const axios = require('axios');
const { where } = require('sequelize');
console.log("📦 Admin routes loaded");
const speakeasy = require('speakeasy');
const Passkey = require('../models/passkey');


exports.getinfo = async (req, res, next) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({ error: 'User ID required' });
    }

    const user = await User.findOne({ where: { userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const card = await Card.findOne({ where: { userId } });
    const money=await Account.findOne({where: {userId}});

    const responseData = {
      id: user.userId,
      username: user.userName,
      email: user.Email,
      phoneNumber: user.phoneNumber,
      cardNumber: card ? card.cardNumber : null,
      money:money.balance
    };

    res.json(responseData);

  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

const { v4: uuidv4 } = require('uuid');
const PendingPayment = require('../models/pending-payment'); 

exports.processPayment = async (req, res) => {
  try {

    const { cardNumber, amount, username, email } = req.body;
    const paymentAmount = parseFloat(amount);

    if (!cardNumber || !amount) {
      return res.status(400).json({ success: false, message: 'البيانات ناقصة' });
    }


    const card = await Card.findOne({
      where: { cardNumber },
      include: [{ model: Account }],
    });

    if (!card) {
      throw new Error('بطاقة غير صالحة');
    }

    if (!card.account) {
      throw new Error('الحساب غير صالح');
    }

    const userId = card.account.userId;

    const deviceTokenEntry = await Phone.findOne({ where: { userId } });

    if (!deviceTokenEntry) {
      throw new Error('لا يوجد توكن للمستخدم');
    }

    if (!deviceTokenEntry.deviceToken) {
      throw new Error('لا يوجد توكن للمستخدم');
    }

    const userDeviceToken = deviceTokenEntry.deviceToken;
    const transactionId = "1";


    await admin.messaging().send({
      token: userDeviceToken,
      notification: {
        title: 'طلب دفع جديد',
        body: `هل توافق على دفع ${paymentAmount}؟`,
      },
      data: {
        userId: userId.toString(),
        amount: paymentAmount.toString(),
        cardNumber,
        transactionId,
      },
    });


    await PendingPayment.create({
      transactionId,
      userId,
      cardNumber,
      amount: paymentAmount,
      status: 'pending',
    });


    res.json({
      success: true,
      message: 'تم إرسال الإشعار، بانتظار موافقة المستخدم.',
      transactionId,
    });

  } catch (err) {
 
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.approvePayment = async (req, res) => {
  try {
    console.log('efqwefqwefwefw');
    const { userId, amount, cardNumber } = req.body;
    const paymentAmount = parseFloat(parseFloat(amount).toFixed(2));
     transactionId="1";


    if (!userId || !amount || !cardNumber || !transactionId) {
      return res.status(400).json({ success: false, message: 'بيانات ناقصة' });
    }

    const card = await Card.findOne({
      where: { cardNumber },
      include: [{ model: Account, required: true }],
    });
    if (!card) {
      throw new Error('تفاصيل البطاقة غير صحيحة');
    }

    console.log(JSON.stringify(card, null, 2));

    if (!card.account) {
      throw new Error('البطاقة غير مرتبطة بحساب صالح');
    }

    if (!card) throw new Error('تفاصيل البطاقة غير صحيحة');

    if (card.account.balance < paymentAmount) {
      throw new Error('الرصيد غير كافٍ');
    }

  await sequelize.query(
  'UPDATE accounts SET balance = balance - :amount WHERE accountId = :accountId',
  {
    replacements: {
      amount: paymentAmount,
      accountId: card.account.accountId,
    },
    type: sequelize.QueryTypes.UPDATE,
  }
);
    await card.account.reload();

    const io = req.app.get('io');
    io.to(transactionId).emit('payment-result', {
      status: 'approved',
      transactionId,
      amount: paymentAmount,
    });

    await PendingPayment.update(
      { status: 'approved' },
      { where: { transactionId } }
    );

    res.json({ success: true, message: 'تمت الموافقة على العملية' });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
exports.rejectPayment = async (req, res) => {
  try {
    const { userId, amount, cardNumber } = req.body;
        transactionId="1";


    if (!userId || !amount || !cardNumber || !transactionId) {
      return res.status(400).json({ success: false, message: 'بيانات ناقصة' });
    }

    const io = req.app.get('io');
    io.to(transactionId).emit('payment-result', {
      status: 'rejected',
      transactionId,
      amount,
    });

    await PendingPayment.update(
      { status: 'rejected' },
      { where: { transactionId } }
    );

    res.json({ success: true, message: 'تم الرفض وإبلاغ الموقع التجاري' });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.verify = async (req, res) => {
  const { email, phoneNumber, otp, publicKey } = req.body;
  if (!email || !phoneNumber || !otp || !publicKey) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  try {
    const user = await User.findOne({
      where: { email: email, phoneNumber: phoneNumber }
    });

    if (!user || !user.totpSecret) {
      return res.status(400).json({ error: '2FA not set up for user' });
    }

    const expectedToken = speakeasy.totp({
      secret: user.totpSecret,
      encoding: 'base32'
    });

    const isValid = speakeasy.totp.verify({
      secret: user.totpSecret,
      encoding: 'base32',
      token: otp,
      window: 1,
    });

    console.log('Expected OTP:', expectedToken);
    console.log('Received OTP:', otp);
    console.log('Is Valid:', isValid);

    if (!isValid) {
      return res.status(401).json({ success: false, error: 'Invalid OTP' });
    }

    const transaction = await sequelize.transaction();

    try {
      if (!publicKey.includes('-----BEGIN PUBLIC KEY-----')) {
        await transaction.rollback();
        return res.status(400).json({ error: 'Invalid public key format' });
      }
      const existingUser = await User.findOne({
        where: { Email: email },
        transaction,
      });

      if (!existingUser) {
        await transaction.rollback();
        return res.status(404).json({ error: 'User not found' });
      }
      let passkey = await Passkey.findOne({
        where: { userId: existingUser.userId },
        transaction,
      });

      if (passkey) {
        await passkey.update({ publicKey }, { transaction });
      } else {
        await Passkey.create({
          userId: existingUser.userId,
          publicKey: publicKey,
        }, { transaction });
      }
      await transaction.commit();
      return res.status(200).json({
        success: true,
        user: {
          id: existingUser.userId,
          username: existingUser.userName,
          email: existingUser.Email
        },
        phoneNumber: phoneNumber
      });
    } catch (dbError) {
      await transaction.rollback();
      return res.status(500).json({ error: 'Failed to update public key' });
    }
  } catch (error) {
    console.error('Error verifying OTP:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};


exports.secret = async (req, res) => {
  const { email } = req.body;

  if (!email) return res.status(400).json({ error: 'Missing email' });

  const user = await User.findOne({ where: { email } });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const secret = speakeasy.generateSecret({ length: 20 });

  console.log('Generated TOTP Secret:', secret.base32);
  console.log('OTPAuth URL:', secret.otpauth_url);

  await user.update({ totpSecret: secret.base32 });
  res.json({
    secret: secret.base32,
    otpauthUrl: secret.otpauth_url,
  });
};


//////////////////////////////////////////////////////






///////////////////////////////////////////////////////////////

exports.chargeAnotherAccount = async (req, res, next) => {
  let { cardNumber1, cardNumber2, ammount } = req.body;

  // تأكد من إرسال القيم
  if (!cardNumber1 || !cardNumber2 || !ammount) {
    return res.status(400).json({ message: 'يرجى إرسال كل المعلومات المطلوبة' });
  }

  // تحويل القيمة من string إلى float
  ammount = parseFloat(ammount);

  if (isNaN(ammount) || ammount <= 0) {
    return res.status(400).json({ message: 'قيمة التحويل غير صالحة' });
  }

  const transaction = await sequelize.transaction();

  try {
    const senderCard = await Card.findOne({
      where: { cardNumber: cardNumber1 },
      include: Account,
      transaction,
      lock: true,
    });

    const receiverCard = await Card.findOne({
      where: { cardNumber: cardNumber2 },
      include: Account,
      transaction,
      lock: true,
    });

    if (!senderCard || !senderCard.account) {
      await transaction.rollback();
      return res.status(404).json({ message: 'البطاقة المرسلة أو حسابها غير موجود' });
    }

    if (!receiverCard || !receiverCard.account) {
      await transaction.rollback();
      return res.status(404).json({ message: 'البطاقة المستلمة أو حسابها غير موجود' });
    }

    const senderAccount = senderCard.account;
    const receiverAccount = receiverCard.account;

    if (parseFloat(senderAccount.balance) < ammount) {
      await transaction.rollback();
      return res.status(400).json({ message: 'الرصيد غير كافٍ' });
    }

    // تحديث الأرصدة
    senderAccount.balance = parseFloat(senderAccount.balance) - ammount;
    receiverAccount.balance = parseFloat(receiverAccount.balance) + ammount;

    await senderAccount.save({ transaction });
    await receiverAccount.save({ transaction });

    await transaction.commit();

    return res.status(200).json({ message: 'تم التحويل بنجاح' });

  } catch (error) {
    await transaction.rollback();
    console.error(error);
    return res.status(500).json({ message: 'حدث خطأ أثناء التحويل' });
  }
};
exports.changeUserName = async (req, res) => {
  const { newName } = req.body;
  const userId = req.user.userId;

  if (!newName) return res.status(400).json({ message: 'يرجى إدخال الاسم الجديد' });

  try {
    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });

    user.userName = newName;
    await user.save();

    return res.status(200).json({ message: 'تم تحديث الاسم بنجاح' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'حدث خطأ أثناء التحديث' });
  }
};
exports.changeEmail = async (req, res) => {
  const { newEmail } = req.body;
  const userId = req.user.userId;

  if (!newEmail) return res.status(400).json({ message: 'يرجى إدخال الإيميل الجديد' });

  try {
    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });

    user.Email = newEmail;
    await user.save();

    return res.status(200).json({ message: 'تم تحديث الإيميل بنجاح' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'حدث خطأ أثناء التحديث' });
  }
};
exports.changePhoneNumber = async (req, res) => {
  const { newPhoneNumber } = req.body;
  const userId = req.user.userId;

  if (!newPhoneNumber) return res.status(400).json({ message: 'يرجى إدخال الرقم الجديد' });

  try {
    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });

    user.phoneNumber = newPhoneNumber;
    await user.save();

    return res.status(200).json({ message: 'تم تحديث الرقم بنجاح' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'حدث خطأ أثناء التحديث' });
  }
};
