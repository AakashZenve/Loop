# Loopiaz - Film & Cinema Crew Platform Backend (Java Spring Boot)

This is the backend REST API for **Loopiaz**, built with **Java 21** and **Spring Boot 3.3.x**.

## Technologies
- **Java 21**
- **Spring Boot 3.3.5**
- **Spring Data JPA & Hibernate**
- **H2 In-Memory Database** (instant zero-configuration local persistence)
- **Spring Validation**
- **CORS Configured** for React frontend (`http://localhost:5173`)

## Features & REST APIs
- `GET /api/health` - Server health check
- `GET /api/stats` - Platform counts (crafts, crew, casting, departments)
- `GET /api/departments` - All 24 filmmaking departments
- `GET /api/crafts` - All 24 crafts with stories & taglines (Sound, Direction, Cinematography, Color Grading, Stunts, etc.)
- `GET /api/crafts/{number}` - Craft details by number (e.g. "03", "18", "19", "20")
- `GET /api/crew` - Registered crew members (filter by `department`, `location`, `query`)
- `GET /api/crew/featured` - Featured crew for home page
- `POST /api/crew` - Create your free portfolio page (instant registration)
- `GET /api/filmiaz` - Public legend profiles (Mani Ratnam, Santosh Sivan, Thelma Schoonmaker, A. R. Rahman)
- `GET /api/casting` - Active casting calls & crew briefs
- `POST /api/casting/apply` - Submit an application for an audition or crew call

## How to Run
In this folder (`c:\Users\hp\Downloads\loopiaz\backend`):

```bash
# Using Maven
mvn spring-boot:run
```

Or using Maven wrapper:
```powershell
.\mvnw.cmd spring-boot:run
```

The server starts on:
- API Base: `http://localhost:8080/api`
- H2 Console: `http://localhost:8080/h2-console` (JDBC URL: `jdbc:h2:mem:loopiazdb`, User: `sa`, Password: `<blank>`)
