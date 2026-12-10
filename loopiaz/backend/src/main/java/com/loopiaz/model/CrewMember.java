package com.loopiaz.model;

import jakarta.persistence.*;

@Entity
@Table(name = "crew_members", indexes = {
        @Index(name = "idx_crew_user_id", columnList = "user_id", unique = true),
        @Index(name = "idx_crew_registered", columnList = "registered"),
        @Index(name = "idx_crew_department", columnList = "department"),
        @Index(name = "idx_crew_featured", columnList = "featured")
})
public class CrewMember {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", unique = true)
    private Long userId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String role; // e.g. "ACTOR", "PRODUCER", "DIRECTOR"

    private String department;
    private String location; // e.g. "Bengaluru", "banglore"
    private String languages; // e.g. "Tamil, English, Hindi"
    
    @Column(length = 2000)
    private String bio;

    private String avatarUrl;
    private String coverImageUrl;
    private boolean registered = true;
    private double rating = 5.0;
    private int experienceYears = 0;
    private String ratePerDay = "Flexible";
    private String credits = "Feature films, Independent shorts, TV series";
    private String portfolioUrl;
    private String email;
    private String phone;
    private String showreelUrl;
    private boolean featured = false;

    public CrewMember() {}

    public CrewMember(String name, String role, String department, String location, String languages, String avatarUrl, String bio, boolean featured) {
        this.name = name;
        this.role = role;
        this.department = department;
        this.location = location;
        this.languages = languages;
        this.avatarUrl = avatarUrl;
        this.bio = bio;
        this.featured = featured;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }

    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = department; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getLanguages() { return languages; }
    public void setLanguages(String languages) { this.languages = languages; }

    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }

    public String getAvatarUrl() { return avatarUrl; }
    public void setAvatarUrl(String avatarUrl) { this.avatarUrl = avatarUrl; }

    public String getCoverImageUrl() { return coverImageUrl; }
    public void setCoverImageUrl(String coverImageUrl) { this.coverImageUrl = coverImageUrl; }

    public boolean isRegistered() { return registered; }
    public void setRegistered(boolean registered) { this.registered = registered; }

    public double getRating() { return rating; }
    public void setRating(double rating) { this.rating = rating; }

    public int getExperienceYears() { return experienceYears; }
    public void setExperienceYears(int experienceYears) { this.experienceYears = experienceYears; }

    public String getRatePerDay() { return ratePerDay; }
    public void setRatePerDay(String ratePerDay) { this.ratePerDay = ratePerDay; }

    public String getCredits() { return credits; }
    public void setCredits(String credits) { this.credits = credits; }

    public String getPortfolioUrl() { return portfolioUrl; }
    public void setPortfolioUrl(String portfolioUrl) { this.portfolioUrl = portfolioUrl; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }

    public String getShowreelUrl() { return showreelUrl; }
    public void setShowreelUrl(String showreelUrl) { this.showreelUrl = showreelUrl; }

    public boolean isFeatured() { return featured; }
    public void setFeatured(boolean featured) { this.featured = featured; }
}
