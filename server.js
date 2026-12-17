import express, { urlencoded } from "express";
import { MongoClient } from "mongodb";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// dotenv.config();
import cors from 'cors'
const url = 'mongodb://localhost:27017/'
const dbName = 'medicare'
// console.log(process.env.JWT_SECRET)
// const collectionName = 'login';
const patientsCollectionName ='patient'
const doctorCollectionName = 'doctor';
const appointmentCollectionName = 'appointment';
const addPrescription = 'add-prescription';
const getPrescription ='get-prescription';
const usersCollectionName = "users";

const client = new MongoClient(url);
async function connectDb() {    
    try {
        await client.connect();
        const db = client.db(dbName);
        return db;
    } catch (error) {
        console.log(error)
    }
}

const app = express();
// app.use(express({urlencoded:'true'}))
app.use(express.json()); 
app.use(cors())
app.post('/register', async (req, resp) => {
    try {
        const db = await connectDb();
        const collection = await db.collection(usersCollectionName);

        const { name, email, password } = req.body;

        // Check required fields
        if (!name || !email || !password) {
            return resp.send({
                success: false,
                message: 'All fields are required'
            });
        }

        // Check existing user
        const existingUser = await collection.findOne({ email });

        if (existingUser) {
            return resp.send({
                success: false,
                message: 'Email already registered'
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await collection.insertOne({
            name,
            email,
            password: hashedPassword,
            createdAt: new Date()
        });

        resp.send({
            success: true,
            message: 'Registration successfully completed',
            user
        });

    } catch (error) {
        resp.status(500).send({
            success: false,
            message: 'Registration failed',
            error: error.message
        });
    }
});

app.get('/login', async (req, resp) => {
       const db = await connectDb();
    const collection = await db.collection(usersCollectionName);
    const user = await collection.findOne({});
    console.log(user)
    resp.send({success:true, message:'Data fetch successfully',user});
    resp.end()
})
app.post('/login', async (req, resp) => {
    const db = await connectDb();
    const collection = await db.collection(usersCollectionName);
    const user = await collection.insertOne(req.body);
    resp.send({success:true, message:'Loged in successfully',user});
    resp.end()
})
app.post('/api/patients', async (req, resp) => {
    const db = await connectDb();
    const collection = await db.collection(patientsCollectionName);
    const user = await collection.insertOne(req.body);
    resp.send({success:true, message:'Loged in successfully',user});
    resp.end()
})
app.post('/api/doctors', async (req, resp) => {
    const db = await connectDb();
    const collection = await db.collection(doctorCollectionName);
    const user = await collection.insertOne(req.body);
    resp.send({success:true, message:'Loged in successfully',user});
    resp.end()
})
app.get("/api/patients", async (req, resp) => {
  try {
    const db = await connectDb();
    const collection = db.collection(patientsCollectionName);

    const patients = await collection.find({}).toArray();

    resp.status(200).send({
      success: true,
      patients,
    });
  } catch (error) {
    resp.status(500).send({
      success: false,
      message: "Failed to fetch patients",
    });
  }
});
app.get("/api/doctors", async (req, resp) => {
  try {
    const db = await connectDb();
    const collection = db.collection(doctorCollectionName);

    const doctors = await collection.find({}).toArray();

    resp.status(200).send({
      success: true,
      doctors,
    });
  } catch (error) {
    resp.status(500).send({
      success: false,
      message: "Failed to fetch doctors",
    });
  }
});

app.post('/api/appointment', async (req, res) => {
    try {
        const db = await connectDb();
        const collection = db.collection(appointmentCollectionName);

        const {
            patientId,
            doctorId,
            date,
            time,
            type,
            reason
        } = req.body;

        if (!patientId || !doctorId || !date || !time || !type) {
            return res.status(400).send({
                success: false,
                message: 'Please provide all required fields'
            });
        }

        const appointment = {
            patientId,
            doctorId,
            date,
            time,
            type,
            reason: reason || '',
            status: 'Pending',
            createdAt: new Date()
        };

        const result = await collection.insertOne(appointment);

        res.status(201).send({
            success: true,
            message: 'Appointment booked successfully',
            appointmentId: result.insertedId
        });

    } catch (error) {
        console.error('Book appointment error:', error);

        res.status(500).send({
            success: false,
            message: 'Failed to book appointment'
        });
    }
});
app.get('/api/appointment', async (req, res) => {
    try {
        const db = await connectDb();
        const collection = db.collection(appointmentCollectionName);

        const appointments = await collection
            .find({})
            .sort({ createdAt: -1 })
            .toArray();

        res.status(200).send({
            success: true,
            appointments
        });

    } catch (error) {
        console.error('Get appointments error:', error);

        res.status(500).send({
            success: false,
            message: 'Failed to fetch appointments'
        });
    }
});
app.post('/api/add-prescription', async (req, resp) => {
    try {
        const db = await connectDb();
        const collection = db.collection(addPrescription);

        const prescription = await collection.insertOne(req.body);

        resp.send({
            success: true,
            message: 'Prescription added successfully',
            prescription
        });

    } catch (error) {
        resp.status(500).send({
            success: false,
            message: 'Failed to add prescription',
            error: error.message
        });
    }
});

app.get('/api/get-prescription', async (req, resp) => {
    try {
        const db = await connectDb();
        const collection = db.collection(getPrescription);

        const prescriptions = await collection.find({}).toArray();

        resp.send({
            success: true,
            message: 'Prescriptions fetched successfully',
            total: prescriptions.length,
            prescriptions
        });

    } catch (error) {
        resp.status(500).send({
            success: false,
            message: 'Failed to fetch prescriptions',
            error: error.message
        });
    }
});
app.listen(2300);